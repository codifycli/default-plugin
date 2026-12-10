import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

// GCC is part of most Linux images, so these tests only check the extra versions there and leave the default one.
describe('gcc tests', async () => {
  it('Can install GCC and compile a C++ program', { timeout: 900_000 }, async () => {
    // The macOS runners already have gcc@13, gcc@14 and gcc@15, so look for the g++ of the gcc formula only.
    const gxx = Utils.isMacOS() ? 'ls "$(brew --prefix gcc)"/bin/g++-*' : 'g++ --version';

    await PluginTester.fullTest(pluginPath, [{ type: 'gcc' }], {
      skipUninstall: Utils.isLinux(),
      validateApply: async () => {
        expect(await testSpawn(gxx)).toMatchObject({ status: SpawnStatus.SUCCESS });
        if (Utils.isLinux()) {
          expect(await testSpawn('echo "int main() { return 0; }" | g++ -x c++ - -o /tmp/codify-gcc-test && /tmp/codify-gcc-test'))
            .toMatchObject({ status: SpawnStatus.SUCCESS });
        }
      },
      validateDestroy: async () => {
        expect(await testSpawn(gxx)).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it('Can add and remove extra GCC versions', { timeout: 1_800_000 }, async () => {
    // The GitHub runners come with GCC 13 (and 14 and 15) installed, which would make adding 13 a no-op. Remove it
    // first so the modify step really installs it.
    await (Utils.isMacOS()
      ? testSpawn('brew uninstall --ignore-dependencies gcc@13')
      : testSpawn('env DEBIAN_FRONTEND=noninteractive apt-get remove -y g++-13', { requiresRoot: true }));

    await PluginTester.fullTest(pluginPath, [{ type: 'gcc', versions: ['12'] }], {
      skipUninstall: Utils.isLinux(),
      validateApply: async () => {
        expect(await testSpawn('g++-12 --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{ type: 'gcc', versions: ['12', '13'] }],
        validateModify: async () => {
          expect(await testSpawn('g++-12 --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
          expect(await testSpawn('g++-13 --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('g++-12 --version')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
