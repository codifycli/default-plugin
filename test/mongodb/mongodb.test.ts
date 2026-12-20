import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('MongoDB integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const ping = (port: number) => testSpawn(`mongosh --port ${port} --quiet --norc --eval 'db.runCommand({ ping: 1 }).ok'`);

  it('Installs MongoDB, runs it and changes the port', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'mongodb',
      version: '8.0',
    }], {
      validateApply: async () => {
        expect((await testSpawn('mongod --version')).data).toContain('v8.0.');
        expect((await ping(27_017)).data.trim()).toMatch(/1$/);
        // The database tools come along
        expect(await testSpawn('mongodump --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'mongodb',
          version: '8.0',
          port: 27_018,
        }],
        validateModify: async () => {
          expect((await ping(27_018)).data.trim()).toMatch(/1$/);
          expect(await ping(27_017)).toMatchObject({ status: SpawnStatus.ERROR });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('which mongod')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
