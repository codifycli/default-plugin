import { CreatePlan, DestroyPlan, ModifyPlan, ParameterChange, Resource, ResourceSettings, SpawnStatus, z } from '@codifycli/plugin-core';

import {
  DEFAULT_REDIS_PORT,
  RedisConnection,
  RedisFlavor,
  connectForApply,
  findConnection,
  findInstallation,
  installServer,
  parseConfigGet,
  probeServer,
  runCommands,
  setConfig,
  uninstallServer,
} from './redis-family.js';
import { isAutoStartEnabled, setAutoStart } from '../../utils/services.js';
import { withoutNulls } from '../../utils/without-nulls.js';

/** Settings managed by their own parameter */
const RESERVED_SETTINGS = new Set(['port', 'requirepass']);

/** The schema of redis and valkey, which take the same parameters */
export function redisFamilySchema(flavor: RedisFlavor) {
  return z
    .object({
      autoStart: z
        .boolean()
        .optional()
        .describe('Run the server in the background and start it with the computer (brew services on macOS, systemd on Linux). Defaults to true. When false, the server isn\'t started on its own: Codify starts it when it changes the port, password or settings.'),
      port: z
        .number()
        .int()
        .min(1)
        .max(65_535)
        .optional()
        .describe(`Port the server listens on. Defaults to ${DEFAULT_REDIS_PORT}.`),
      password: z
        .string()
        .min(1)
        .optional()
        .describe(`Password clients must send (requirepass). Use a secret: \${{ secrets.user.${flavor.id.toUpperCase()}_PASSWORD }}.`),
      settings: z
        .record(
          z.string().regex(/^[a-z][\w-]*$/).describe('Name of a setting from the config file (e.g. "maxmemory").'),
          z.union([z.string(), z.number(), z.boolean()]).describe('Value of the setting. true and false are written as yes and no.'),
        )
        .refine((settings) => !Object.keys(settings).some((key) => RESERVED_SETTINGS.has(key)), {
          message: 'Use the port and password parameters instead of settings.port and settings.requirepass.',
        })
        .optional()
        .describe(`Settings from ${flavor.id}.conf (e.g. { "maxmemory": "256mb", "maxmemory-policy": "allkeys-lru", "appendonly": true }). Changed on the running server with CONFIG SET and saved to the config file with CONFIG REWRITE.`),
    })
    .meta({ $comment: `https://github.com/codifycli/default-plugin/blob/main/src/resources/${flavor.id}/README.md` });
}

export type RedisFamilyConfig = z.infer<ReturnType<typeof redisFamilySchema>>;

const UNITS: Record<string, number> = { b: 1, k: 1000, kb: 1024, m: 1000 ** 2, mb: 1024 ** 2, g: 1000 ** 3, gb: 1024 ** 3 };

/** A value as CONFIG GET shows it: yes/no, memory sizes in bytes (256mb -> 268435456), lowercase */
export function normalizeRedisValue(value: unknown): string {
  if (typeof value === 'boolean') {
    return value ? 'yes' : 'no';
  }

  const text = String(value).trim().toLowerCase();
  if (text === 'true') {
    return 'yes';
  }

  if (text === 'false') {
    return 'no';
  }

  const size = /^(\d+)(b|k|kb|m|mb|g|gb)$/.exec(text);
  if (size) {
    return String(Number(size[1]) * UNITS[size[2]]);
  }

  return text;
}

/** The value to send with CONFIG SET */
export function formatRedisValue(value: boolean | number | string): string {
  return typeof value === 'boolean' ? (value ? 'yes' : 'no') : String(value);
}

/** The settings of the config, with the server's value when it differs */
export function shapeRedisSettings(current: Record<string, string>, desired: Record<string, boolean | number | string>): Record<string, boolean | number | string> {
  return Object.fromEntries(Object.entries(desired)
    .filter(([key]) => current[key] !== undefined)
    .map(([key, value]) => [key, normalizeRedisValue(current[key]) === normalizeRedisValue(value) ? value : current[key]]));
}

function settingsEqual(desired: Record<string, unknown>, current: Record<string, unknown>): boolean {
  return Object.keys({ ...desired, ...current }).every((key) =>
    desired?.[key] !== undefined && current?.[key] !== undefined
    && normalizeRedisValue(desired[key]) === normalizeRedisValue(current[key]));
}

/** Settings shared by redis and valkey. Each resource adds its id, schema and registry metadata. */
export function redisFamilySettings(): Omit<ResourceSettings<RedisFamilyConfig>, 'id' | 'operatingSystems' | 'schema'> {
  return {
    requires: { macOS: ['homebrew'] },
    dependencies: ['homebrew'],
    parameterSettings: {
      autoStart: { type: 'boolean', canModify: true, default: true },
      port: { type: 'number', canModify: true },
      password: { canModify: true, isSensitive: true },
      settings: { type: 'object', canModify: true, isEqual: settingsEqual },
    },
  };
}

/** Redis and Valkey: install with Homebrew or the distribution's package, run as a service, port, password and settings */
export abstract class RedisFamilyResource extends Resource<RedisFamilyConfig> {
  protected abstract readonly flavor: RedisFlavor;

  async refresh(input: Partial<RedisFamilyConfig>): Promise<Partial<RedisFamilyConfig> | null> {
    const parameters = withoutNulls(input);
    const installation = await findInstallation(this.flavor);
    if (!installation) {
      return null;
    }

    const autoStart = await isAutoStartEnabled(installation.service);
    const connection = await findConnection(this.flavor, parameters);
    if (!connection) {
      // A server that asks for another password: the password has to change. A stopped server can't be read: the rest
      // is taken as configured.
      const answer = await probeServer(installation, parameters);
      return { ...parameters, autoStart, password: answer === 'auth' ? undefined : parameters.password };
    }

    const config = await this.readConfig(connection);
    return {
      autoStart,
      port: connection.port,
      password: connection.password,
      settings: parameters.settings ? shapeRedisSettings(config, parameters.settings) : undefined,
    };
  }

  async create(plan: CreatePlan<RedisFamilyConfig>): Promise<void> {
    const { autoStart = true, password, port, settings } = plan.desiredConfig;

    await installServer(this.flavor, autoStart);
    // A config file left by an earlier install may already set them
    const connection = await connectForApply(this.flavor, { password, port });

    // The port last: the connection uses the old one until then
    await setConfig(connection, {
      ...Object.fromEntries(Object.entries(settings ?? {}).map(([k, v]) => [k, formatRedisValue(v)])),
      ...(password === undefined ? {} : { requirepass: password }),
      ...(port === undefined || port === connection.port ? {} : { port: String(port) }),
    });
  }

  async modify(pc: ParameterChange<RedisFamilyConfig>, plan: ModifyPlan<RedisFamilyConfig>): Promise<void> {
    if (pc.name === 'autoStart') {
      const installation = (await findInstallation(this.flavor))!;
      await setAutoStart(installation.service, Boolean(pc.newValue));
      return;
    }

    // Connect with the values that are live: other parameters may change in the same apply
    const connection = await connectForApply(this.flavor, {
      fallbackPort: plan.currentConfig.port,
      password: plan.desiredConfig.password,
      port: plan.desiredConfig.port,
    });

    switch (pc.name) {
      case 'port': {
        await setConfig(connection, { port: String(pc.newValue) });
        break;
      }

      case 'password': {
        // Removing the password from the config leaves it set: clients would lose access without notice
        if (pc.newValue !== undefined) {
          await setConfig(connection, { requirepass: String(pc.newValue) });
        }

        break;
      }

      case 'settings': {
        const previous = (pc.previousValue ?? {}) as Record<string, unknown>;
        const changed = Object.entries((pc.newValue ?? {}) as Record<string, boolean | number | string>)
          .filter(([key, value]) => previous[key] === undefined || normalizeRedisValue(previous[key]) !== normalizeRedisValue(value));
        await setConfig(connection, Object.fromEntries(changed.map(([k, v]) => [k, formatRedisValue(v)])));
        break;
      }
    }
  }

  async destroy(_plan: DestroyPlan<RedisFamilyConfig>): Promise<void> {
    const installation = await findInstallation(this.flavor);
    if (installation) {
      await uninstallServer(installation);
    }
  }

  private async readConfig(connection: RedisConnection): Promise<Record<string, string>> {
    const { output, status } = await runCommands(connection, ['CONFIG GET *']);
    return status === SpawnStatus.SUCCESS ? parseConfigGet(output) : {};
  }
}
