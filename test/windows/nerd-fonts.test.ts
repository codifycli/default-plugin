import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

describe('nerd-fonts integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const fontsDir = path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'Windows', 'Fonts');

  async function installed(prefix: string): Promise<string[]> {
    const files = await fs.readdir(fontsDir).catch(() => []);
    return files.filter((f) => f.startsWith(prefix));
  }

  async function registered(prefix: string): Promise<boolean> {
    const { output } = await powershell(String.raw`(Get-Item 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts').GetValueNames() -join "\n"`);
    return output.split(/\r?\n/).some((name) => name.startsWith(prefix));
  }

  it('Installs, registers and removes a Nerd Font', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'nerd-fonts', fonts: ['NerdFontsSymbolsOnly'] }], {
      skipUninstall: true,
      validateApply: async () => {
        expect((await installed('SymbolsNerdFont')).length).toBeGreaterThan(0);
        expect(await registered('SymbolsNerdFont')).toBe(true);
      },
    });

    await PluginTester.uninstall(pluginPath, [{ type: 'nerd-fonts', fonts: ['NerdFontsSymbolsOnly'] }], {
      validateDestroy: async () => {
        expect(await installed('SymbolsNerdFont')).toEqual([]);
        expect(await registered('SymbolsNerdFont')).toBe(false);
      },
    });
  });
});
