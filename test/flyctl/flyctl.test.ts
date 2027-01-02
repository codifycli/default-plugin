import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('flyctl resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs flyctl with its fly command and removes it again', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'flyctl' }], {
      validateApply: async () => {
        const version = await testSpawn('flyctl version');
        expect(version.status).toBe(SpawnStatus.SUCCESS);
        expect(version.data).toMatch(/\d+\.\d+\.\d+/);

        // Both names work: the docs use fly
        expect(await testSpawn('fly version')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      validateDestroy: async () => {
        expect(await testSpawn('command -v flyctl')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('command -v fly')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
