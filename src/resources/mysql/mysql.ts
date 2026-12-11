import { ExampleConfig, ResourceSettings } from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory } from '@codifycli/schemas';

import { MYSQL } from './mysql-family.js';
import { MysqlFamilyResource, mysqlFamilySettings } from './mysql-family-resource.js';
import { MysqlFamilyConfig, mysqlFamilySchema } from './mysql-schema.js';

export const schema = mysqlFamilySchema(MYSQL, '8.4')
  .describe('Installs a MySQL database server, runs it in the background and creates databases and users with their privileges. Also sets the root password, the port and server options.');

export type MysqlConfig = MysqlFamilyConfig;

const defaultConfig: Partial<MysqlConfig> = {
  autoStart: true,
  users: [],
  databases: [],
};

const exampleApp: ExampleConfig = {
  title: 'MySQL for a web app',
  description: 'Install MySQL with a database for the app and a user that has every privilege on it.',
  configs: [{
    type: 'mysql',
    databases: [{ name: 'app_development', charset: 'utf8mb4' }],
    users: [{ name: 'app', password: '<Replace me here!>', databases: ['app_development'] }],
  }],
};

const exampleLts: ExampleConfig = {
  title: 'MySQL 8.4 LTS with a root password',
  description: 'Install the 8.4 long term support release on macOS, protect root with a password and allow more connections.',
  configs: [{
    type: 'mysql',
    version: '8.4',
    rootPassword: '<Replace me here!>',
    settings: { max_connections: 500 },
    databases: [{ name: 'analytics' }],
  }],
};

export class MysqlResource extends MysqlFamilyResource {
  protected readonly flavor = MYSQL;

  getSettings(): ResourceSettings<MysqlConfig> {
    return {
      id: 'mysql',
      ...mysqlFamilySettings(MYSQL),
      operatingSystems: [OS.Darwin, OS.Linux],
      // Debian has no MySQL packages (default-mysql-server is MariaDB)
      linuxDistros: [LinuxDistro.UBUNTU, LinuxDistro.MINT, LinuxDistro.POP_OS, LinuxDistro.ELEMENTARY_OS, LinuxDistro.RPM_BASED],
      schema,
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['database', 'sql', 'db', 'mysqld', 'oracle'],
        homepage: 'https://www.mysql.com',
        alternatives: ['mariadb'],
        defaultConfig,
        exampleConfigs: {
          example1: exampleApp,
          example2: exampleLts,
        },
      },
    };
  }
}
