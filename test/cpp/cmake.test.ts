import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

// The GitHub Linux runners ship their own cmake and ninja in /usr/local/bin, which Codify doesn't manage. Check the
// commands of the packages instead (/usr/bin), so those copies don't hide what Codify installed and removed.
const cmake = Utils.isLinux() ? '/usr/bin/cmake --version' : 'cmake --version';
const ninja = Utils.isLinux() ? '/usr/bin/ninja --version' : 'ninja --version';

describe('cmake tests', async () => {
  it('Can install CMake and add and remove Ninja', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'cmake' }], {
      validateApply: async () => {
        expect(await testSpawn(cmake)).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{ type: 'cmake', ninja: true }],
        validateModify: async () => {
          expect(await testSpawn(cmake)).toMatchObject({ status: SpawnStatus.SUCCESS });
          expect(await testSpawn(ninja)).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn(cmake)).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn(ninja)).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
