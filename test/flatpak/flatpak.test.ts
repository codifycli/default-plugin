import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

// Small apps from Flathub (they share the freedesktop runtime)
const FIRST = 'org.gnome.Calculator';
const SECOND = 'io.github.flattool.Warehouse';
const THIRD = 'org.gnome.TextEditor';

describe('Flatpak resource integration tests', { skip: !Utils.isLinux() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs, changes and removes system wide apps', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'flatpak',
      install: [FIRST, SECOND],
    }], {
      validateApply: async () => {
        expect(await testSpawn('which flatpak')).toMatchObject({ status: SpawnStatus.SUCCESS });
        const remotes = (await testSpawn('flatpak remotes --system --columns=name')).data;
        expect(remotes).toContain('flathub');
        const list = (await testSpawn('flatpak list --system --app --columns=application')).data;
        expect(list).toContain(FIRST);
        expect(list).toContain(SECOND);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'flatpak',
          install: [FIRST, THIRD],
        }],
        validateModify: async () => {
          const list = (await testSpawn('flatpak list --system --app --columns=application')).data;
          expect(list).toContain(FIRST);
          expect(list).toContain(THIRD);
          expect(list).not.toContain(SECOND);
        },
      },
      validateDestroy: async () => {
        // itemsOnly: the apps go, flatpak stays
        expect(await testSpawn('which flatpak')).toMatchObject({ status: SpawnStatus.SUCCESS });
        const list = (await testSpawn('flatpak list --system --app --columns=application')).data;
        expect(list).not.toContain(FIRST);
        expect(list).not.toContain(THIRD);
      },
    });
  });

  it('Installs apps and remotes for the current user', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'flatpak',
      user: true,
      remotes: [{ name: 'flathub-beta', url: 'https://flathub.org/beta-repo/flathub-beta.flatpakrepo' }],
      install: [FIRST],
    }], {
      validateApply: async () => {
        const remotes = (await testSpawn('flatpak remotes --user --columns=name')).data;
        expect(remotes).toContain('flathub');
        expect(remotes).toContain('flathub-beta');
        const list = (await testSpawn('flatpak list --user --app --columns=application')).data;
        expect(list).toContain(FIRST);
      },
      validateDestroy: async () => {
        const list = (await testSpawn('flatpak list --user --app --columns=application')).data;
        expect(list).not.toContain(FIRST);
      },
    });

    await testSpawn('flatpak remote-delete --user flathub-beta');
  });
});
