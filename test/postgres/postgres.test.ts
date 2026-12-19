import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const psql = (sql: string, port = 5432) => testSpawn(`psql -X -At -h ${Utils.isMacOS() ? '/tmp' : '/var/run/postgresql'} -p ${port} -d postgres -c "${sql}"`);

describe('Postgres integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // The GitHub Ubuntu runners come with PostgreSQL 18 installed (stopped). Codify won't move a server to another major
  // version, so remove it on CI before testing 17.
  beforeAll(async () => {
    if (Utils.isLinux() && process.env.CI && Utils.isDebianBased()) {
      await testSpawn('systemctl stop postgresql; DEBIAN_FRONTEND=noninteractive apt-get purge -y "postgresql-[0-9]*" "postgresql-client-[0-9]*" postgresql-common postgresql-client-common; rm -rf /var/lib/postgresql /etc/postgresql', { requiresRoot: true });
    }
  }, 300_000);

  it('Installs PostgreSQL with users, databases and settings', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'postgres',
      version: '17',
      users: [{ name: 'codify_app', password: 'first-pass', createdb: true }],
      databases: [{ name: 'codify_test', owner: 'codify_app', extensions: ['pg_trgm'] }],
      settings: { max_connections: 150 },
    }], {
      validateApply: async () => {
        expect((await psql('SHOW server_version')).data).toMatch(/^17\./m);
        expect((await psql("SELECT rolcreatedb FROM pg_roles WHERE rolname = 'codify_app'")).data.trim()).toBe('t');
        expect((await psql("SELECT pg_get_userbyid(datdba) FROM pg_database WHERE datname = 'codify_test'")).data.trim()).toBe('codify_app');
        expect((await psql('SHOW max_connections')).data.trim()).toBe('150');
        expect(await testSpawn("psql -X -At -d codify_test -c \"SELECT extname FROM pg_extension WHERE extname = 'pg_trgm'\" -h " + (Utils.isMacOS() ? '/tmp' : '/var/run/postgresql')))
          .toMatchObject({ status: SpawnStatus.SUCCESS, data: expect.stringContaining('pg_trgm') });
        expect(await testSpawn('PGPASSWORD=first-pass psql -X -h 127.0.0.1 -U codify_app -d codify_test -Atc "SELECT 1"'))
          .toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'postgres',
          version: '17',
          port: 5433,
          users: [{ name: 'codify_app', password: 'second-pass', createdb: true }],
          databases: [
            { name: 'codify_test', owner: 'codify_app', extensions: ['pg_trgm'] },
            { name: 'codify_test2' },
          ],
          // Needs a restart
          settings: { max_connections: 160 },
        }],
        validateModify: async () => {
          expect((await psql('SHOW max_connections', 5433)).data.trim()).toBe('160');
          expect((await psql("SELECT datname FROM pg_database WHERE datname = 'codify_test2'", 5433)).data.trim()).toBe('codify_test2');
          expect(await testSpawn('PGPASSWORD=second-pass psql -X -h 127.0.0.1 -p 5433 -U codify_app -d codify_test -Atc "SELECT 1"'))
            .toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        if (Utils.isMacOS()) {
          expect(await testSpawn('brew list --formula postgresql@17')).toMatchObject({ status: SpawnStatus.ERROR });
        } else {
          expect(await testSpawn('ls /usr/lib/postgresql/17/bin/postgres /usr/pgsql-17/bin/postgres')).toMatchObject({ status: SpawnStatus.ERROR });
        }
      },
    });
  });
});
