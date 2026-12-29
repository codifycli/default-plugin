import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { PluginProcess } from '@codifycli/plugin-test/dist/plugin-process';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

/**
 * pacman is destroyed item by item (destroy mode itemsOnly): the plan is a modify that removes the packages, so
 * PluginTester.uninstall (which expects a destroy) can't run it. This sends the plan the CLI sends for a destroy.
 */
async function destroyPackages(state: Record<string, unknown>): Promise<void> {
  const plugin = new PluginProcess(pluginPath);
  try {
    await plugin.initialize();
    const plan = await plugin.plan({
      core: { type: 'pacman' },
      desired: undefined,
      isStateful: true,
      state,
    });
    expect(plan.parameters).toContainEqual(expect.objectContaining({ name: 'install', operation: 'remove' }));
    await plugin.apply({ planId: plan.planId });
  } finally {
    plugin.kill();
  }
}

describe('Pacman resource integration tests', { skip: !Utils.isArchBased() }, () => {
  it('Can install, modify and uninstall pacman packages', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'pacman',
      install: ['figlet', 'jq'],
    }], {
      skipUninstall: true,
      validateApply: async () => {
        expect(await testSpawn('which figlet')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('which jq')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'pacman',
          install: ['figlet', 'tree'],
        }],
        validateModify: async () => {
          expect(await testSpawn('which tree')).toMatchObject({ status: SpawnStatus.SUCCESS });
          // A normal apply is stateless: a package taken off the list is left alone
          expect(await testSpawn('pacman -Q jq')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
    });

    await destroyPackages({ install: ['figlet', 'jq', 'tree'] });

    // The packages go, pacman stays
    expect(await testSpawn('pacman -Q figlet')).toMatchObject({ status: SpawnStatus.ERROR });
    expect(await testSpawn('pacman -Q jq')).toMatchObject({ status: SpawnStatus.ERROR });
    expect(await testSpawn('pacman -Q tree')).toMatchObject({ status: SpawnStatus.ERROR });
    expect(await testSpawn('which pacman')).toMatchObject({ status: SpawnStatus.SUCCESS });
  });

  it('Installs without upgrading when update is false', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'pacman',
      install: ['cowsay'],
      update: false,
    }], {
      skipUninstall: true,
      validateApply: async () => {
        expect(await testSpawn('which cowsay')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
    });

    await destroyPackages({ install: ['cowsay'], update: false });
    expect(await testSpawn('pacman -Q cowsay')).toMatchObject({ status: SpawnStatus.ERROR });
  });
});
