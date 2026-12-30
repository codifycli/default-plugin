import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

async function isInstalled(id: string): Promise<boolean> {
  const { output } = await powershell(`winget list --id ${id} --exact --accept-source-agreements --disable-interactivity`);
  return output.toLowerCase().includes(id.toLowerCase());
}

describe('winget integration tests', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs, adds and removes packages', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'winget',
      packages: ['jqlang.jq'],
    }], {
      // winget itself is part of Windows (destroy mode itemsOnly): the uninstall below removes the packages
      skipUninstall: true,
      validateApply: async () => {
        expect(await isInstalled('jqlang.jq')).toBe(true);
        expect((await powershell('jq --version')).output).toContain('jq-');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'winget',
          packages: ['jqlang.jq', 'BurntSushi.ripgrep.MSVC'],
        }],
        validateModify: async () => {
          expect(await isInstalled('BurntSushi.ripgrep.MSVC')).toBe(true);
        },
      },
    });

    await PluginTester.uninstall(pluginPath, [{
      type: 'winget',
      packages: ['jqlang.jq', 'BurntSushi.ripgrep.MSVC'],
    }], {
      validateDestroy: async () => {
        expect(await isInstalled('jqlang.jq')).toBe(false);
        expect(await isInstalled('BurntSushi.ripgrep.MSVC')).toBe(false);
      },
    });
  });
});
