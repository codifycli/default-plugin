import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('poetry resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  // The CLI adds pipx from poetry's requires. The test installs it first, so the modify plan only holds poetry
  beforeAll(async () => {
    await PluginTester.install(pluginPath, [{ type: 'pipx' }]);
  }, 300_000);

  it('Installs Poetry with pipx, sets its config and adds plugins', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      {
        type: 'poetry',
        config: {
          'virtualenvs.in-project': true,
          'installer.max-workers': 4,
        },
        plugins: ['poetry-plugin-export'],
      },
    ], {
      validateApply: async () => {
        expect(await testSpawn('poetry --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('pipx list --short')).toMatchObject({ data: expect.stringContaining('poetry') });

        expect((await testSpawn('poetry config virtualenvs.in-project')).data.trim()).toBe('true');
        expect((await testSpawn('poetry config installer.max-workers')).data.trim()).toBe('4');
        expect((await testSpawn('poetry self show plugins')).data).toContain('poetry-plugin-export');
        expect(await testSpawn('poetry export --help')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [
          {
            type: 'poetry',
            config: {
              'virtualenvs.in-project': true,
            },
            plugins: ['poetry-plugin-export', 'poetry-plugin-shell'],
          },
        ],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          // Taken out of the config: no longer managed, so it keeps its value
          expect((await testSpawn('poetry config installer.max-workers')).data.trim()).toBe('4');
          expect((await testSpawn('poetry config virtualenvs.in-project')).data.trim()).toBe('true');
          expect((await testSpawn('poetry self show plugins')).data).toContain('poetry-plugin-shell');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('poetry --version')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });

    // installer.max-workers wasn't managed any more, so destroy left it: clean up for the next run
    await fs.rm(path.join(os.homedir(), 'Library', 'Application Support', 'pypoetry', 'config.toml'), { force: true });
    await fs.rm(path.join(os.homedir(), '.config', 'pypoetry', 'config.toml'), { force: true });
  });

  afterAll(async () => {
    if ((await testSpawn('poetry --version')).status === SpawnStatus.SUCCESS) {
      await PluginTester.uninstall(pluginPath, [{ type: 'poetry' }]);
    }
  }, 120_000);
});
