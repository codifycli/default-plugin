import { CreatePlan, DestroyPlan, ModifyPlan, ParameterChange, Resource, ResourceSettings, Utils } from '@codifycli/plugin-core';

import { connectForApply, findConnection, logAdminAccount, runSql, canLogIn } from './mysql-client.js';
import {
  DEFAULT_MYSQL_PORT,
  MysqlFlavor,
  MysqlInstallation,
  findInstallation,
  installServer,
  readServerOptions,
  uninstallServer,
  writeServerOptions,
} from './mysql-family.js';
import { MysqlDatabasesParameter } from './databases-parameter.js';
import { MysqlFamilyConfig } from './mysql-schema.js';
import { ServerSettingValue, normalizeOptionName, normalizeSettingValue, quoteString, versionMatches } from './mysql-sql.js';
import { MysqlUsersParameter } from './users-parameter.js';
import { isAutoStartEnabled, restartService, setAutoStart, waitFor } from '../../utils/services.js';
import { withoutNulls } from '../../utils/without-nulls.js';

/** Settings shared by mysql and mariadb. Each resource adds its id, schema, distros and registry metadata. */
export function mysqlFamilySettings(flavor: MysqlFlavor): Omit<ResourceSettings<MysqlFamilyConfig>, 'id' | 'operatingSystems' | 'schema'> {
  return {
    requires: { macOS: ['homebrew'] },
    dependencies: ['homebrew'],
    parameterSettings: {
      // Only Homebrew installs a chosen version
      version: { canModify: true, primary: true, isEqual: (desired: unknown, current: unknown) => !Utils.isMacOS() || versionMatches(String(desired), String(current)) },
      autoStart: { type: 'boolean', canModify: true, default: true },
      port: { type: 'number', canModify: true },
      rootPassword: { canModify: true, isSensitive: true },
      settings: { type: 'object', canModify: true, isEqual: settingsEqual },
      users: { stateful: new MysqlUsersParameter(flavor), order: 1, primary: true, destroyItems: true },
      'users[*].password': { isSensitive: true },
      databases: { stateful: new MysqlDatabasesParameter(flavor), order: 2, primary: true, destroyItems: true },
    },
  };
}

function settingsEqual(desired: Record<string, unknown>, current: Record<string, unknown>): boolean {
  const normalized = (settings: Record<string, unknown>) => Object.fromEntries(Object.entries(settings ?? {})
    .map(([k, v]) => [normalizeOptionName(k), normalizeSettingValue(v)]));
  const d = normalized(desired);
  const c = normalized(current);
  return Object.keys({ ...d, ...c }).every((key) => d[key] === c[key]);
}

/** The settings of the option file, keyed like the config declares them */
export function shapeSettings(options: Record<string, string>, desired?: Record<string, ServerSettingValue>): Record<string, ServerSettingValue> {
  const result: Record<string, ServerSettingValue> = {};
  for (const [key, value] of Object.entries(options)) {
    if (key !== 'port') {
      result[key] = value;
    }
  }

  for (const [key, value] of Object.entries(desired ?? {})) {
    const current = options[normalizeOptionName(key)];
    if (current !== undefined) {
      delete result[normalizeOptionName(key)];
      result[key] = normalizeSettingValue(current) === normalizeSettingValue(value) ? value : current;
    }
  }

  return result;
}

/** MySQL and MariaDB: install with Homebrew or the distribution's packages, run as a service, databases and users */
export abstract class MysqlFamilyResource extends Resource<MysqlFamilyConfig> {
  protected abstract readonly flavor: MysqlFlavor;

  async refresh(input: Partial<MysqlFamilyConfig>): Promise<Partial<MysqlFamilyConfig> | null> {
    const parameters = withoutNulls(input);
    const installation = await findInstallation(this.flavor, parameters.version);
    if (!installation) {
      return null;
    }

    const options = await readServerOptions(installation);
    const settings = shapeSettings(options, parameters.settings);

    let rootPassword: string | undefined;
    if (parameters.rootPassword !== undefined && await canLogIn(installation, 'root', parameters.rootPassword)) {
      ({ rootPassword } = parameters);
    }

    return {
      version: installation.version,
      autoStart: await isAutoStartEnabled(installation.service),
      port: options.port === undefined ? DEFAULT_MYSQL_PORT : Number(options.port),
      rootPassword,
      settings: Object.keys(settings).length > 0 ? settings : undefined,
    };
  }

  async create(plan: CreatePlan<MysqlFamilyConfig>): Promise<void> {
    const { autoStart = true, port, rootPassword, settings, version } = plan.desiredConfig;

    const installation = await installServer(this.flavor, version, autoStart);
    const connection = await connectForApply(this.flavor, { version });
    logAdminAccount(this.flavor);

    if (port !== undefined || settings) {
      await this.writeOptionsAndRestart(installation, port, settings ?? {}, undefined);
    }

    if (rootPassword !== undefined) {
      await runSql(connection, this.rootPasswordSql(rootPassword));
    }
  }

  async modify(pc: ParameterChange<MysqlFamilyConfig>, plan: ModifyPlan<MysqlFamilyConfig>): Promise<void> {
    const installation = (await findInstallation(this.flavor, plan.currentConfig.version))!;

    switch (pc.name) {
      case 'version': {
        throw new Error(`${this.flavor.name} ${pc.previousValue} is installed and the config asks for ${pc.newValue}. Codify doesn't move a server to another version: back up your databases, destroy ${this.flavor.id} and apply again.`);
      }

      case 'autoStart': {
        await setAutoStart(installation.service, Boolean(pc.newValue));
        break;
      }

      case 'port':
      case 'settings': {
        const { port, rootPassword, settings } = plan.desiredConfig;
        await this.writeOptionsAndRestart(installation, port, settings ?? {}, rootPassword);
        break;
      }

      case 'rootPassword': {
        if (pc.newValue === undefined) {
          break;
        }

        const connection = await connectForApply(this.flavor, { version: plan.currentConfig.version });
        // The old password isn't known: on macOS MySQL, root must still log in without one
        await runSql(connection, this.rootPasswordSql(String(pc.newValue)));
        break;
      }
    }
  }

  async destroy(plan: DestroyPlan<MysqlFamilyConfig>): Promise<void> {
    const installation = await findInstallation(this.flavor, plan.currentConfig.version);
    if (installation) {
      await uninstallServer(installation);
    }
  }

  /** SQL that sets root's password */
  protected rootPasswordSql(password: string): string {
    return this.flavor.id === 'mysql'
      ? `ALTER USER 'root'@'localhost' IDENTIFIED WITH caching_sha2_password BY ${quoteString(password)};`
      // Keeps the socket login of root (sudo mariadb) and adds the password
      : `ALTER USER 'root'@'localhost' IDENTIFIED VIA unix_socket OR mysql_native_password USING PASSWORD(${quoteString(password)});`;
  }

  private async writeOptionsAndRestart(
    installation: MysqlInstallation,
    port: number | undefined,
    settings: Record<string, ServerSettingValue>,
    rootPassword: string | undefined,
  ): Promise<void> {
    await writeServerOptions(installation, port, settings);
    await restartService(installation.service);
    await waitFor(async () => (await findConnection(this.flavor, { rootPassword, version: installation.version })) !== null, this.flavor.name);
  }
}
