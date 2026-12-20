import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { PluginProcess } from '@codifycli/plugin-test/dist/plugin-process';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

// Small apps from Flathub (they share the freedesktop runtime)
const FIRST = 'org.gnome.Calculator';
const SECOND = 'io.github.flattool.Warehouse';
const THIRD = 'org.gnome.TextEditor';

const pluginPath = path.resolve('./src/index.ts');

async function installedApps(scope: '--system' | '--user'): Promise<string> {
  return (await testSpawn(`flatpak list ${scope} --app --columns=application`)).data;
}

/**
 * flatpak is destroyed item by item (destroy mode itemsOnly): the plan is a modify that removes the apps, so
 * PluginTester.uninstall (which expects a destroy) can't run it. This sends the plan the CLI sends for a destroy.
 */
async function destroyApps(state: Record<string, unknown>): Promise<void> {
  const plugin = new PluginProcess(pluginPath);
  try {
    await plugin.initialize();
    const plan = await plugin.plan({
      core: { type: 'flatpak' },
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

describe('Flatpak resource integration tests', { skip: !Utils.isLinux() }, () => {
  it('Installs and removes system wide apps', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'flatpak',
      install: [FIRST, SECOND],
    }], {
      skipUninstall: true,
      validateApply: async () => {
        expect(await testSpawn('which flatpak')).toMatchObject({ status: SpawnStatus.SUCCESS });
        const remotes = (await testSpawn('flatpak remotes --system --columns=name')).data;
        expect(remotes).toContain('flathub');
        const list = await installedApps('--system');
        expect(list).toContain(FIRST);
        expect(list).toContain(SECOND);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'flatpak',
          install: [FIRST, THIRD],
        }],
        validateModify: async () => {
          const list = await installedApps('--system');
          expect(list).toContain(FIRST);
          expect(list).toContain(THIRD);
          // A normal apply is stateless: an app taken off the list is left alone
          expect(list).toContain(SECOND);
        },
      },
    });

    await destroyApps({ install: [FIRST, SECOND, THIRD] });

    // The apps go, flatpak stays
    expect(await testSpawn('which flatpak')).toMatchObject({ status: SpawnStatus.SUCCESS });
    const list = await installedApps('--system');
    expect(list).not.toContain(FIRST);
    expect(list).not.toContain(SECOND);
    expect(list).not.toContain(THIRD);
  });

  it('Installs apps and remotes for the current user', { timeout: 900_000 }, async () => {
    const config = {
      type: 'flatpak',
      user: true,
      remotes: [{ name: 'flathub-beta', url: 'https://flathub.org/beta-repo/flathub-beta.flatpakrepo' }],
      install: [FIRST],
    };

    await PluginTester.fullTest(pluginPath, [config], {
      skipUninstall: true,
      validateApply: async () => {
        const remotes = (await testSpawn('flatpak remotes --user --columns=name')).data;
        expect(remotes).toContain('flathub');
        expect(remotes).toContain('flathub-beta');
        expect(await installedApps('--user')).toContain(FIRST);
        // Nothing went into the system installation
        expect(await installedApps('--system')).not.toContain(FIRST);
      },
    });

    const { type: _type, ...state } = config;
    await destroyApps(state);
    expect(await installedApps('--user')).not.toContain(FIRST);

    await testSpawn('flatpak remote-delete --user flathub-beta');
  });
});
