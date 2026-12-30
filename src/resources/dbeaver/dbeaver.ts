import { ExampleConfig, ResourceSettings, z } from '@codifycli/plugin-core';
import { OS, ResourceCategory } from '@codifycli/schemas';

import { WorkAppDefinition, WorkAppResource } from '../work-apps/work-app-resource.js';
import { LinuxPackageFormat } from '../work-apps/work-app-utils.js';
import { ConnectionsParameter } from './connections-parameter.js';

const schema = z
  .object({
    connections: z
      .array(z.object({
        name: z.string().min(1).describe('Name of the connection in DBeaver\'s Database Navigator (e.g. "Local Postgres"). Connections are matched by name.'),
        type: z.enum(['postgresql', 'mysql']).describe('The database: "postgresql" or "mysql" (MySQL 8 and newer).'),
        host: z.string().min(1).optional().describe('Host name of the server. Defaults to "localhost".'),
        port: z.number().int().min(1).max(65_535).optional().describe('Port of the server. Defaults to 5432 for PostgreSQL and 3306 for MySQL.'),
        database: z.string().min(1).optional().describe('Database to open (e.g. "app_development"). Leave it out to connect to the server\'s default database.'),
      }).describe('A connection to a database server.'))
      .optional()
      .describe('Connections to add to DBeaver (e.g. [{ "name": "Local Postgres", "type": "postgresql", "database": "postgres" }]). No password is stored: DBeaver asks for the user name and password the first time you connect. Connections you made in DBeaver yourself are kept.'),
  })
  .meta({ $comment: 'https://github.com/codifycli/default-plugin/blob/main/src/resources/dbeaver/README.md' })
  .describe('Installs DBeaver Community, the free database GUI and SQL editor for PostgreSQL, MySQL, SQLite and more, on macOS (Homebrew cask) and Linux (DBeaver\'s .deb or .rpm, the Arch package), and adds database connections to it.');

export type DbeaverConfig = z.infer<typeof schema>;

const DBEAVER: WorkAppDefinition = {
  name: 'DBeaver',
  macOS: { app: 'DBeaver.app', cask: 'dbeaver-community' },
  linux: {
    commands: ['dbeaver-ce', 'dbeaver'],
    packages: { deb: 'dbeaver-ce', rpm: 'dbeaver-ce' },
    repositoryPackages: { pacman: 'dbeaver' },
    downloadUrl: async (format: LinuxPackageFormat) => format === 'rpm'
      ? 'https://dbeaver.io/files/dbeaver-ce-latest-stable.x86_64.rpm'
      : 'https://dbeaver.io/files/dbeaver-ce_latest_amd64.deb',
    unsupportedMessage: 'DBeaver only makes Linux packages for Debian based (Ubuntu, Debian, Mint) and Red Hat based (Fedora, RHEL) systems, and Arch has its own package. Elsewhere, install io.dbeaver.DBeaverCommunity with the flatpak resource.',
    aptSources: [],
  },
};

const exampleConnection: ExampleConfig = {
  title: 'DBeaver with a local PostgreSQL connection',
  description: 'Install DBeaver and add a connection to the PostgreSQL server on this computer, ready to browse tables and run queries.',
  configs: [{
    type: 'dbeaver',
    connections: [{ name: 'Local Postgres', type: 'postgresql', database: 'postgres' }],
  }],
};

const examplePostgres: ExampleConfig = {
  title: 'PostgreSQL server with DBeaver',
  description: 'Install a PostgreSQL server with an app database, and DBeaver already connected to it.',
  configs: [
    { type: 'postgres', databases: [{ name: 'app_development' }] },
    {
      type: 'dbeaver',
      connections: [{ name: 'App (development)', type: 'postgresql', database: 'app_development' }],
      dependsOn: ['postgres'],
    },
  ],
};

export class DbeaverResource extends WorkAppResource<DbeaverConfig> {
  protected readonly app = DBEAVER;

  getSettings(): ResourceSettings<DbeaverConfig> {
    return {
      id: 'dbeaver',
      operatingSystems: [OS.Darwin, OS.Linux],
      requires: { macOS: ['homebrew'] },
      destroy: { removeStatefulParametersFirst: true },
      schema,
      parameterSettings: {
        connections: { stateful: new ConnectionsParameter(), order: 1, primary: true },
      },
      registry: {
        category: ResourceCategory.DATABASES,
        keywords: ['database', 'sql', 'gui', 'client', 'postgres', 'mysql', 'sqlite', 'query', 'erd'],
        homepage: 'https://dbeaver.io',
        alternatives: ['pgcli'],
        defaultConfig: { connections: [] },
        exampleConfigs: {
          example1: exampleConnection,
          example2: examplePostgres,
        },
      },
    };
  }
}
