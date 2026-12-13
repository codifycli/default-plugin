import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { PluginProcess } from '@codifycli/plugin-test/dist/plugin-process';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const isMacOS = os.platform() === 'darwin';

function fontDirectory(font: string): string {
  return isMacOS
    ? path.join(os.homedir(), 'Library', 'Fonts')
    : path.join(os.homedir(), '.local', 'share', 'fonts', 'NerdFonts', font);
}

async function fontFiles(font: string, prefix: string): Promise<string[]> {
  try {
    return (await fs.readdir(fontDirectory(font))).filter((f) => f.startsWith(prefix) && /\.(ttf|otf)$/.test(f));
  } catch {
    return [];
  }
}

describe('nerd-fonts resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs Nerd Fonts, adds one and removes them', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'nerd-fonts',
      fonts: ['NerdFontsSymbolsOnly'],
    }], {
      validateApply: async () => {
        expect((await fontFiles('NerdFontsSymbolsOnly', 'SymbolsNerdFont')).length).toBeGreaterThan(0);

        if (!isMacOS && (await testSpawn('which fc-list')).status === SpawnStatus.SUCCESS) {
          const { data } = await testSpawn('fc-list');
          expect(data).toContain('Symbols Nerd Font');
        }
      },
      testModify: {
        modifiedConfigs: [{
          type: 'nerd-fonts',
          fonts: ['NerdFontsSymbolsOnly', 'Hack'],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          expect((await fontFiles('Hack', 'HackNerdFont')).length).toBeGreaterThan(0);
          expect((await fontFiles('NerdFontsSymbolsOnly', 'SymbolsNerdFont')).length).toBeGreaterThan(0);
        },
      },
      // nerd-fonts is destroyed item by item (destroy mode itemsOnly): the plan is a modify that removes the fonts, so
      // PluginTester.uninstall (which expects a destroy) can't run it
      skipUninstall: true,
    });

    const plugin = new PluginProcess(pluginPath);
    try {
      await plugin.initialize();
      const plan = await plugin.plan({
        core: { type: 'nerd-fonts' },
        desired: undefined,
        isStateful: true,
        state: { fonts: ['NerdFontsSymbolsOnly', 'Hack'] },
      });
      expect(plan.parameters).toContainEqual(expect.objectContaining({ name: 'fonts', operation: 'remove' }));
      await plugin.apply({ planId: plan.planId });
    } finally {
      plugin.kill();
    }

    expect(await fontFiles('Hack', 'HackNerdFont')).toEqual([]);
    expect(await fontFiles('NerdFontsSymbolsOnly', 'SymbolsNerdFont')).toEqual([]);
    if (!isMacOS) {
      await expect(fs.stat(fontDirectory('Hack'))).rejects.toThrow();
    }
  });
});
