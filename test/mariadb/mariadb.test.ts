import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

// Codify's admin account: the current user, over the socket
const admin = (sql: string) => testSpawn(`mariadb --batch --skip-column-names -e "${sql}"`);

describe('MariaDB integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const unsupported = false;

  // The GitHub Ubuntu runners come with MySQL installed, and MariaDB refuses to install next to it. Remove it on CI so
  // the tests start from a clean machine (the mysql tests do the same), whichever job this file lands in.
  beforeAll(async () => {
    if (Utils.isLinux() && process.env.CI && Utils.isDebianBased()) {
      await testSpawn('systemctl stop mysql; DEBIAN_FRONTEND=noninteractive apt-get purge -y "mysql-server*" "mysql-client*"; rm -rf /var/lib/mysql /var/log/mysql', { requiresRoot: true });
    }
  }, 300_000);

  it.skipIf(unsupported)('Installs MariaDB with databases, users and settings', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'mariadb',
      databases: [{ name: 'codify_test', charset: 'utf8mb4' }],
      users: [{ name: 'codify_app', password: 'first-pass', databases: ['codify_test'] }],
      settings: { max_connections: 150 },
    }], {
      validateApply: async () => {
        expect((await admin('SELECT @@max_connections')).data.trim()).toBe('150');
        expect((await admin("SELECT DEFAULT_CHARACTER_SET_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = 'codify_test'")).data.trim()).toBe('utf8mb4');
        expect(await testSpawn('mariadb -u codify_app -pfirst-pass codify_test -e "SELECT 1"')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'mariadb',
          port: 3307,
          databases: [{ name: 'codify_test', charset: 'utf8mb4' }, { name: 'codify_test2' }],
          users: [{ name: 'codify_app', password: 'second-pass', databases: ['codify_test', 'codify_test2'] }],
          settings: { max_connections: 160 },
        }],
        validateModify: async () => {
          const user = 'mariadb -u codify_app -psecond-pass --batch --skip-column-names';
          expect((await testSpawn(`${user} codify_test2 -e "SELECT @@port, @@max_connections"`)).data).toMatch(/3307\s+160/);
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn(Utils.isMacOS() ? 'brew list --formula mariadb' : 'ls /usr/sbin/mariadbd')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn(Utils.isMacOS() ? 'test -e "$(brew --prefix)/var/mysql"' : 'test -e /var/lib/mysql')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it.skipIf(unsupported)('Sets the root password', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'mariadb',
      rootPassword: 'codify-root',
      databases: [{ name: 'codify_root_test' }],
    }], {
      validateApply: async () => {
        expect(await testSpawn('mariadb -u root -pcodify-root -e "SHOW DATABASES"')).toMatchObject({
          status: SpawnStatus.SUCCESS,
          data: expect.stringContaining('codify_root_test'),
        });
      },
    });
  });
});
