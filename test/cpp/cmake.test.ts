import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

describe('cmake tests', async () => {
  it('Can install CMake and add and remove Ninja', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'cmake' }], {
      validateApply: async () => {
        expect(await testSpawn('cmake --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{ type: 'cmake', ninja: true }],
        validateModify: async () => {
          expect(await testSpawn('cmake --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
          expect(await testSpawn('ninja --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('cmake --version')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('ninja --version')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
