import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import * as fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { configPath } from '../../src/resources/ghostty/ghostty-utils.js';

/** Ghostty is a GUI app: check it's there without starting it (the runners have no display) */
async function isInstalled(): Promise<boolean> {
  if (Utils.isMacOS()) {
    return fsSync.existsSync('/Applications/Ghostty.app');
  }

  return fsSync.existsSync('/snap/bin/ghostty') || (await testSpawn('command -v ghostty')).status === SpawnStatus.SUCCESS;
}

describe('ghostty integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  // The runners can set XDG_CONFIG_HOME: ask the same function the resource uses
  const conf = configPath(os.homedir(), (f) => fsSync.existsSync(f), { XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME }, Utils.isMacOS());

  it('Installs Ghostty and writes its theme, font and options', { timeout: 900_000 }, async () => {
    // A line of the user's own, which must survive every step
    await fs.mkdir(path.dirname(conf), { recursive: true });
    await fs.writeFile(conf, '# my own settings\nconfirm-close-surface = false\n');

    await PluginTester.fullTest(pluginPath, [{
      type: 'ghostty',
      theme: 'Catppuccin Mocha',
      fontSize: 14,
      settings: { 'window-padding-x': '8', 'cursor-style': 'bar' },
    }], {
      validateApply: async () => {
        expect(await isInstalled()).toBe(true);

        const contents = await fs.readFile(conf, 'utf8');
        expect(contents).toContain('confirm-close-surface = false');
        expect(contents).toContain('theme = Catppuccin Mocha');
        expect(contents).toContain('font-size = 14');
        expect(contents).toContain('window-padding-x = 8');
        expect(contents).toContain('cursor-style = bar');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'ghostty',
          fontSize: 16,
          settings: { 'window-padding-x': '4' },
          extraConfig: 'keybind = ctrl+shift+t=new_tab',
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const contents = await fs.readFile(conf, 'utf8');
          expect(contents).toContain('font-size = 16');
          expect(contents).toContain('window-padding-x = 4');
          expect(contents).not.toContain('cursor-style');
          expect(contents).not.toContain('theme = ');
          expect(contents).toContain('keybind = ctrl+shift+t=new_tab');
          expect(contents.match(/>>> codify ghostty/g)).toHaveLength(1);
        },
      },
      validateDestroy: async () => {
        expect(await isInstalled()).toBe(false);
        const contents = await fs.readFile(conf, 'utf8');
        expect(contents).not.toContain('codify ghostty');
        expect(contents).toContain('confirm-close-surface = false');
      },
    });

    await fs.rm(conf, { force: true });
  });
});
