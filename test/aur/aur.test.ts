import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('AUR resource integration tests', { skip: !Utils.isArchBased() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  // yay-bin is prebuilt and downgrade and neofetch are shell scripts, so nothing is compiled
  it('Installs yay and AUR packages, then removes them', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'aur',
      install: ['downgrade'],
    }], {
      validateApply: async () => {
        expect(await testSpawn('which yay')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('pacman -Qm downgrade')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        // A normal apply is stateless and never removes a package taken off the list, so add one: destroy removes both
        modifiedConfigs: [{
          type: 'aur',
          install: ['downgrade', 'neofetch'],
        }],
        validateModify: async () => {
          expect(await testSpawn('pacman -Qm neofetch')).toMatchObject({ status: SpawnStatus.SUCCESS });
          expect(await testSpawn('pacman -Qm downgrade')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('pacman -Qm neofetch')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('pacman -Qm downgrade')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('which yay')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it('Can use paru instead of yay', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'aur',
      helper: 'paru',
      install: ['downgrade'],
    }], {
      validateApply: async () => {
        expect(await testSpawn('which paru')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('pacman -Qm downgrade')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      validateDestroy: async () => {
        expect(await testSpawn('which paru')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('pacman -Qm downgrade')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
