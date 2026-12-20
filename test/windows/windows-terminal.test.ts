import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseJsonc } from '../../src/utils/jsonc.js';
import { findSettingsFile } from '../../src/resources/windows-terminal/terminal-utils.js';
import { powershell } from './windows-spawn.js';

async function settings(): Promise<Record<string, any>> {
  const file = await findSettingsFile(process.env.LOCALAPPDATA!, async (candidate) => fs.access(candidate).then(() => true, () => false));
  return parseJsonc(await fs.readFile(file, 'utf8')) as Record<string, any>;
}

describe('windows-terminal integration tests', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs Windows Terminal and edits its settings', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'windows-terminal',
      theme: 'dark',
      copyOnSelect: true,
      profileDefaults: { fontFace: 'Cascadia Mono', fontSize: 11 },
    }], {
      validateApply: async () => {
        expect((await powershell('Get-Command wt.exe -ErrorAction Stop | Out-Null')).exitCode).toBe(0);
        const json = await settings();
        expect(json.theme).toBe('dark');
        expect(json.copyOnSelect).toBe(true);
        expect(json.profiles.defaults.font).toEqual({ face: 'Cascadia Mono', size: 11 });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'windows-terminal',
          theme: 'light',
          copyOnSelect: false,
          profileDefaults: { fontFace: 'Cascadia Code', fontSize: 11, colorScheme: 'Campbell' },
        }],
        validateModify: async () => {
          const json = await settings();
          expect(json.theme).toBe('light');
          expect(json.copyOnSelect).toBe(false);
          expect(json.profiles.defaults.font.face).toBe('Cascadia Code');
          expect(json.profiles.defaults.colorScheme).toBe('Campbell');
        },
      },
      validateDestroy: async () => {
        // The settings are removed, the app stays (Windows 11 comes with it)
        const json = await settings();
        expect(json.theme).toBeUndefined();
        expect(json.copyOnSelect).toBeUndefined();
        expect(json.profiles.defaults.colorScheme).toBeUndefined();
      },
    });
  });
});
