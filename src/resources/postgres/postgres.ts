import {
  CreatePlan,
  DestroyPlan,
  ExampleConfig,
  ModifyPlan,
  ParameterChange,
  Resource,
  ResourceSettings,
  getPty,
  z,
} from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory } from '@codifycli/schemas';

import { DEFAULT_POSTGRES_PORT, PostgresConnection, connectForApply, findConnection, runSql } from './postgres-client.js';
import {
  DEFAULT_POSTGRES_VERSION,
  installPostgres,
  installedMajors,
  isPostgresAutoStart,
  pickMajor,
  postgresLayout,
  setPostgresAutoStart,
  uninstallPostgres,
} from './postgres-install.js';
import { RESERVED_POSTGRES_SETTINGS, quoteLiteral } from './postgres-sql.js';
import { PostgresDatabasesParameter } from './databases-parameter.js';
import { PostgresSettingsParameter, restartPostgres } from './settings-parameter.js';
import { PostgresUsersParameter } from './users-parameter.js';
import { withoutNulls } from '../../utils/without-nulls.js';

const identifier = z.string().min(1).max(63);

export const schema = z
  .object({
    version: z
      .string()
      .regex(/^\d+$/)
      .optional()
      .describe(`Major version of PostgreSQL to install (e.g. "17"). Defaults to ${DEFAULT_POSTGRES_VERSION}. Codify doesn't move an installed server to another major version: that needs a data migration with pg_upgrade.`),
    autoStart: z
      .boolean()
      .optional()
      .describe('Run the server in the background and start it with the computer (brew services on macOS, systemd on Linux). Defaults to true. When false, the server isn\'t started on its own: Codify starts it when it changes databases, users or settings.'),
    port: z
      .number()
      .int()
      .min(1)
      .max(65_535)
      .optional()
      .describe(`Port the server listens on. Defaults to ${DEFAULT_POSTGRES_PORT}.`),
    users: z
      .array(z.object({
        name: identifier.describe('Name of the role, used to log in (e.g. "app").'),
        password: z.string().optional().describe('Password of the role. Use a secret: ${{ secrets.user.POSTGRES_PASSWORD }}.'),
        superuser: z.boolean().optional().describe('Whether the role is a superuser, which bypasses every permission check.'),
        createdb: z.boolean().optional().describe('Whether the role can create databases. Test frameworks that create a test database need it.'),
      }))
      .optional()
      .describe('Login roles to create (e.g. [{ "name": "app", "password": "...", "createdb": true }]). Removing one from the list drops it, and what it owned goes to your own superuser role.'),
    databases: z
      .array(z.object({
        name: identifier.describe('Name of the database (e.g. "app_development").'),
        owner: identifier.optional().describe('Role that owns the database. Defaults to your own superuser role. Declare the role in users.'),
        extensions: z
          .array(z.string().min(1))
          .optional()
          .describe('Extensions to create in the database (e.g. ["vector", "pg_trgm", "uuid-ossp"]). Extensions that aren\'t part of PostgreSQL, like pgvector and PostGIS, must be installed first.'),
      }))
      .optional()
      .describe('Databases to create (e.g. [{ "name": "app_development", "owner": "app" }]). Removing one from the list drops it with all its data.'),
    settings: z
      .record(
        z.string().regex(/^[A-Za-z_][\w.]*$/).describe('Name of a server setting (e.g. "shared_buffers").'),
        z.union([z.string(), z.number(), z.boolean()]).describe('Value of the setting.'),
      )
      .refine((settings) => !Object.keys(settings).some((key) => RESERVED_POSTGRES_SETTINGS.has(key)), {
        message: 'Use the port parameter instead of settings.port. unix_socket_directories can\'t be changed by Codify.',
      })
      .optional()
      .describe('Server settings from postgresql.conf (e.g. { "max_connections": 200, "log_statement": "all" }). Set with ALTER SYSTEM; the server is reloaded, or restarted for settings that need it. port and unix_socket_directories aren\'t allowed here.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/postgres/README.md' })
  .describe('Installs a PostgreSQL database server, runs it in the background and creates databases, users (roles) and extensions. Also sets server settings like max_connections.');

export type PostgresConfig = z.infer<typeof schema>;

const defaultConfig: Partial<PostgresConfig> = {
  version: DEFAULT_POSTGRES_VERSION,
  autoStart: true,
  users: [],
  databases: [],
};

const exampleApp: ExampleConfig = {
  title: 'PostgreSQL for a web app',
  description: 'Install PostgreSQL with a role for the app and its development and test databases, the setup Rails, Django and Prisma projects expect.',
  configs: [{
    type: 'postgres',
    version: DEFAULT_POSTGRES_VERSION,
    users: [{ name: 'app', password: '<Replace me here!>', createdb: true }],
    databases: [
      { name: 'app_development', owner: 'app' },
      { name: 'app_test', owner: 'app' },
    ],
  }],
};

const exampleTuned: ExampleConfig = {
  title: 'PostgreSQL with query logging and pgcli',
  description: 'Install PostgreSQL that logs every statement and accepts more connections, plus pgcli to query it with auto-completion.',
  configs: [
    {
      type: 'postgres',
      version: DEFAULT_POSTGRES_VERSION,
      databases: [{ name: 'scratch', extensions: ['pg_trgm', 'uuid-ossp'] }],
      settings: { log_statement: 'all', max_connections: 200 },
    },
    { type: 'pgcli' },
  ],
};

export class PostgresResource extends Resource<PostgresConfig> {
  getSettings(): ResourceSettings<PostgresConfig> {
    return {
      id: 'postgres',
      requires: { macOS: ['homebrew'] },
      operatingSystems: [OS.Darwin, OS.Linux],
      linuxDistros: [LinuxDistro.DEBIAN_BASED, LinuxDistro.RPM_BASED],
      schema,
      dependencies: ['homebrew'],
      parameterSettings: {
        version: { canModify: true, primary: true },
        autoStart: { type: 'boolean', canModify: true, default: true },
        port: { type: 'number', canModify: true },
        settings: { stateful: new PostgresSettingsParameter(), order: 1 },
        users: { stateful: new PostgresUsersParameter(), order: 2, primary: true, destroyItems: true },
        'users[*].password': { isSensitive: true },
        databases: { stateful: new PostgresDatabasesParameter(), order: 3, primary: true, destroyItems: true },
      },
      registry: {
        category: ResourceCategory.DATABASES,
        keywords: ['postgresql', 'database', 'sql', 'db', 'pgvector', 'psql'],
        homepage: 'https://www.postgresql.org',
        alternatives: ['mysql', 'mariadb'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleApp,
          example2: exampleTuned,
        },
      },
    };
  }

  async refresh(input: Partial<PostgresConfig>): Promise<Partial<PostgresConfig> | null> {
    const parameters = withoutNulls(input);
    const major = pickMajor(await installedMajors(), parameters.version);
    if (!major) {
      return null;
    }

    const conn = await findConnection({ port: parameters.port, version: major });
    return {
      version: major,
      // A stopped server can't say which port it uses
      port: conn?.port ?? parameters.port ?? DEFAULT_POSTGRES_PORT,
      autoStart: await isPostgresAutoStart(major),
    };
  }

  async create(plan: CreatePlan<PostgresConfig>): Promise<void> {
    const { autoStart = true, port, version = DEFAULT_POSTGRES_VERSION } = plan.desiredConfig;

    await installPostgres(version, autoStart);
    const conn = await connectForApply({ version });

    if (port !== undefined && port !== conn.port) {
      await setPort(conn, port);
    }
  }

  async modify(pc: ParameterChange<PostgresConfig>, plan: ModifyPlan<PostgresConfig>): Promise<void> {
    const major = plan.currentConfig.version!;

    switch (pc.name) {
      case 'version': {
        throw new Error(`PostgreSQL ${pc.previousValue} is installed and the config asks for ${pc.newValue}. Codify doesn't move a server to another major version, because its data has to be migrated with pg_upgrade. Set version to ${pc.previousValue}, or migrate the data and uninstall ${pc.previousValue} first.`);
      }

      case 'port': {
        const conn = await connectForApply({ port: pc.previousValue as number, version: major });
        await setPort(conn, pc.newValue as number);
        break;
      }

      case 'autoStart': {
        await setPostgresAutoStart(major, Boolean(pc.newValue));
        break;
      }
    }
  }

  async destroy(plan: DestroyPlan<PostgresConfig>): Promise<void> {
    await uninstallPostgres(plan.currentConfig.version!);
  }
}

/** Debian's tools read the port from postgresql.conf, so it's changed there. Elsewhere with ALTER SYSTEM. */
async function setPort(conn: PostgresConnection, port: number): Promise<void> {
  await (postgresLayout() === 'debian'
    ? getPty().spawn(`pg_conftool ${conn.major} main set port ${port}`, { requiresRoot: true })
    : runSql(conn, `ALTER SYSTEM SET port = ${quoteLiteral(String(port))};`));

  await restartPostgres({ ...conn, port });
}

