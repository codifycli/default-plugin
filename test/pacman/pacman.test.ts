import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Pacman resource integration tests', { skip: !Utils.isArchBased() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can install, modify and uninstall pacman packages', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'pacman',
      install: ['figlet', 'jq'],
    }], {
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
          expect(await testSpawn('pacman -Q jq')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('pacman -Q figlet')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('pacman -Q tree')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('which pacman')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
    });
  });

  it('Installs without upgrading when update is false', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'pacman',
      install: ['cowsay'],
      update: false,
    }], {
      validateApply: async () => {
        expect(await testSpawn('which cowsay')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
    });
  });
});
