import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import * as fsSync from 'node:fs';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { configPath } from '../../src/resources/kitty/kitty-utils.js';

describe('kitty integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  // The runners can set XDG_CONFIG_HOME: ask the same function the resource uses
  const conf = configPath(os.homedir(), (f) => fsSync.existsSync(f), { KITTY_CONFIG_DIRECTORY: process.env.KITTY_CONFIG_DIRECTORY, XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME }, Utils.isMacOS());
  const themeFile = path.join(path.dirname(conf), 'codify-theme.conf');

  it('Installs kitty and writes its theme, font and options', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'kitty',
      theme: 'Catppuccin-Mocha',
      fontSize: 14,
      settings: { window_padding_width: '8', cursor_shape: 'beam' },
    }], {
      validateApply: async () => {
        const version = await testSpawn('kitty --version');
        expect(version).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(version.data).toContain('kitty');
        expect(await testSpawn('kitten --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const contents = await fs.readFile(conf, 'utf8');
        expect(contents).toContain('include codify-theme.conf');
        expect(contents).toContain('font_size 14');
        expect(contents).toContain('window_padding_width 8');
        expect(contents).toContain('cursor_shape beam');

        // The theme file holds the colors kitty includes
        const theme = await fs.readFile(themeFile, 'utf8');
        expect(theme).toMatch(/^background\s+#/m);

        if (Utils.isLinux()) {
          const desktop = await fs.readFile(path.join(os.homedir(), '.local/share/applications/kitty.desktop'), 'utf8');
          expect(desktop).toContain(path.join(os.homedir(), '.local/kitty.app/bin/kitty'));
        }
      },
      testModify: {
        modifiedConfigs: [{
          type: 'kitty',
          fontSize: 16,
          settings: { window_padding_width: '4' },
          extraConfig: 'map ctrl+shift+t new_tab_with_cwd',
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const contents = await fs.readFile(conf, 'utf8');
          expect(contents).toContain('font_size 16');
          expect(contents).toContain('window_padding_width 4');
          expect(contents).not.toContain('cursor_shape');
          expect(contents).not.toContain('include codify-theme.conf');
          expect(contents).toContain('map ctrl+shift+t new_tab_with_cwd');
          expect(contents.match(/>>> codify kitty/g)).toHaveLength(1);
          await expect(fs.access(themeFile)).rejects.toThrow();
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('which kitty')).toMatchObject({ status: SpawnStatus.ERROR });
        const contents = await fs.readFile(conf, 'utf8').catch(() => '');
        expect(contents).not.toContain('codify kitty');
        if (Utils.isLinux()) {
          await expect(fs.access(path.join(os.homedir(), '.local/kitty.app'))).rejects.toThrow();
        }
      },
    });
  });
});
