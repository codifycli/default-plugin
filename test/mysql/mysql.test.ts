import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

// Codify's admin account: root on Homebrew, an account named like the current user on Linux
const admin = (sql: string) => testSpawn(`mysql ${Utils.isMacOS() ? '-u root' : ''} --batch --skip-column-names -e "${sql}"`);

describe('MySQL integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  // Debian has no MySQL packages
  const unsupported = Utils.isLinux() && await Utils.isDebian();

  // The GitHub Ubuntu runners come with MySQL installed and a password on root, which Codify can't log in with
  // (that's what rootPassword is for). Remove it on CI so the tests start from a clean install.
  beforeAll(async () => {
    if (!unsupported && Utils.isLinux() && process.env.CI && Utils.isDebianBased()) {
      await testSpawn('systemctl stop mysql; DEBIAN_FRONTEND=noninteractive apt-get purge -y "mysql-server*" "mysql-client*"; rm -rf /var/lib/mysql /var/log/mysql', { requiresRoot: true });
    }
  }, 300_000);

  it.skipIf(unsupported)('Installs MySQL with databases, users and settings', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'mysql',
      databases: [{ name: 'codify_test', charset: 'utf8mb4' }],
      users: [{ name: 'codify_app', password: 'first-pass', databases: ['codify_test'] }],
      settings: { max_connections: 150 },
    }], {
      validateApply: async () => {
        expect((await admin('SELECT @@max_connections')).data.trim()).toBe('150');
        expect((await admin("SELECT DEFAULT_CHARACTER_SET_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = 'codify_test'")).data.trim()).toBe('utf8mb4');
        expect(await testSpawn('mysql -u codify_app -pfirst-pass codify_test -e "SELECT 1"')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'mysql',
          port: 3307,
          databases: [{ name: 'codify_test', charset: 'utf8mb4' }, { name: 'codify_test2' }],
          users: [{ name: 'codify_app', password: 'second-pass', databases: ['codify_test', 'codify_test2'] }],
          settings: { max_connections: 160 },
        }],
        validateModify: async () => {
          const user = 'mysql -u codify_app -psecond-pass --batch --skip-column-names';
          expect((await testSpawn(`${user} codify_test2 -e "SELECT @@port, @@max_connections"`)).data).toMatch(/3307\s+160/);
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn(Utils.isMacOS() ? 'brew list --formula mysql' : 'ls /usr/sbin/mysqld')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn(Utils.isMacOS() ? 'test -e "$(brew --prefix)/var/mysql"' : 'test -e /var/lib/mysql')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it.skipIf(unsupported)('Sets the root password', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'mysql',
      rootPassword: 'codify-root',
      databases: [{ name: 'codify_root_test' }],
    }], {
      validateApply: async () => {
        expect(await testSpawn('mysql -u root -pcodify-root -e "SHOW DATABASES"')).toMatchObject({
          status: SpawnStatus.SUCCESS,
          data: expect.stringContaining('codify_root_test'),
        });
      },
    });
  });
});
