import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

async function isEnabled(name: string): Promise<boolean> {
  const { output } = await powershell(`(Get-CimInstance -ClassName Win32_OptionalFeature -Filter "Name = '${name}'").InstallState`);
  return output.trim() === '1';
}

/**
 * Turns a small feature on and off that needs no restart (TFTP client). Needs an administrator (GitHub's Windows
 * runners are) and a Windows client edition; Windows Server names its features differently.
 */
describe('windows-features integration tests', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Turns features on and off', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'windows-features',
      features: ['TFTP'],
    }], {
      // Windows itself isn't removed (destroy mode itemsOnly): the uninstall below turns the features off
      skipUninstall: true,
      validateApply: async () => {
        expect(await isEnabled('TFTP')).toBe(true);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'windows-features',
          features: ['TFTP', 'TelnetClient'],
        }],
        validateModify: async () => {
          expect(await isEnabled('TelnetClient')).toBe(true);
        },
      },
    });

    await PluginTester.uninstall(pluginPath, [{
      type: 'windows-features',
      features: ['TFTP', 'TelnetClient'],
    }], {
      validateDestroy: async () => {
        expect(await isEnabled('TFTP')).toBe(false);
        expect(await isEnabled('TelnetClient')).toBe(false);
      },
    });
  });
});
