import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

/** pipx_metadata.json of an app. pipx list fails on the runner, where an environment was made by a newer pipx. */
async function packageMetadata(name: string): Promise<any> {
  const { data } = await testSpawn('pipx environment --value PIPX_LOCAL_VENVS');
  const venvs = data.trim().split('\n').at(-1)!.trim();
  return JSON.parse(await fs.readFile(path.join(venvs, name, 'pipx_metadata.json'), 'utf8'));
}

describe('pipx resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  beforeAll(async () => {
    // GitHub's Ubuntu runners come with pipx installed with pip, outside the package manager: start without it, like
    // a new machine
    if (Utils.isLinux()) {
      await testSpawn('apt-get remove -y pipx', { requiresRoot: true });
      await testSpawn('python3 -m pip uninstall -y --break-system-packages pipx', { requiresRoot: true });
      for (let i = 0; i < 3; i++) {
        const { status, data } = await testSpawn('command -v pipx');
        const binary = data.trim().split('\n').at(-1)?.trim();
        if (status !== SpawnStatus.SUCCESS || !binary?.startsWith('/')) {
          break;
        }

        await testSpawn(`rm -f '${binary}'`, { requiresRoot: true });
      }
    }
  });

  it('Installs pipx and manages apps, their dependencies\' commands and injected packages', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'pipx',
      packages: ['pycowsay', { name: 'httpie' }],
    }], {
      validateApply: async () => {
        expect(await testSpawn('pipx --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('pycowsay codify')).toMatchObject({
          status: SpawnStatus.SUCCESS,
          data: expect.stringContaining('codify'),
        });
        expect(await testSpawn('http --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'pipx',
          packages: ['pycowsay', { name: 'httpie', includeDeps: true, inject: ['pyjokes'] }],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const httpie = await packageMetadata('httpie');
          expect(httpie.main_package.include_dependencies).toBe(true);
          expect(Object.keys(httpie.injected_packages)).toContain('pyjokes');

          // --include-deps puts the commands of httpie's dependencies (Pygments) in pipx's bin folder
          const { data: binDir } = await testSpawn('pipx environment --value PIPX_BIN_DIR');
          expect(await testSpawn(`test -x "${binDir.trim().split('\n').at(-1)!.trim()}/pygmentize"`)).toMatchObject({ status: SpawnStatus.SUCCESS });
          expect(await testSpawn('pycowsay codify')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('pipx --version')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('pycowsay codify')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
