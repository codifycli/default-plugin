import { ExampleConfig, ResourceSettings } from '@codifycli/plugin-core';
import { LinuxDistro, OS, ResourceCategory } from '@codifycli/schemas';

import { MARIADB } from '../mysql/mysql-family.js';
import { MysqlFamilyResource, mysqlFamilySettings } from '../mysql/mysql-family-resource.js';
import { MysqlFamilyConfig, mysqlFamilySchema } from '../mysql/mysql-schema.js';

export const schema = mysqlFamilySchema(MARIADB, '11.8')
  .describe('Installs a MariaDB database server (the open source fork of MySQL), runs it in the background and creates databases and users with their privileges. Also sets the root password, the port and server options.');

export type MariadbConfig = MysqlFamilyConfig;

const defaultConfig: Partial<MariadbConfig> = {
  autoStart: true,
  users: [],
  databases: [],
};

const exampleApp: ExampleConfig = {
  title: 'MariaDB for a web app',
  description: 'Install MariaDB with a database for the app and a user that has every privilege on it.',
  configs: [{
    type: 'mariadb',
    databases: [{ name: 'app_development', charset: 'utf8mb4', collation: 'utf8mb4_unicode_ci' }],
    users: [{ name: 'app', password: '<Replace me here!>', databases: ['app_development'] }],
  }],
};

const exampleLts: ExampleConfig = {
  title: 'MariaDB 11.8 LTS for a WordPress site',
  description: 'Install the 11.8 long term support release on macOS with a WordPress database and user, and a bigger buffer pool.',
  configs: [{
    type: 'mariadb',
    version: '11.8',
    settings: { innodb_buffer_pool_size: '512M' },
    databases: [{ name: 'wordpress', charset: 'utf8mb4' }],
    users: [{ name: 'wordpress', password: '<Replace me here!>', databases: ['wordpress'] }],
  }],
};

export class MariadbResource extends MysqlFamilyResource {
  protected readonly flavor = MARIADB;

  getSettings(): ResourceSettings<MariadbConfig> {
    return {
      id: 'mariadb',
      ...mysqlFamilySettings(MARIADB),
      operatingSystems: [OS.Darwin, OS.Linux],
      linuxDistros: [LinuxDistro.DEBIAN_BASED, LinuxDistro.RPM_BASED],
      schema,
      registry: {
        category: ResourceCategory.UTILITIES,
        keywords: ['mysql', 'database', 'sql', 'db', 'mariadbd'],
        homepage: 'https://mariadb.org',
        defaultConfig,
        exampleConfigs: {
          example1: exampleApp,
          example2: exampleLts,
        },
      },
    };
  }
}
