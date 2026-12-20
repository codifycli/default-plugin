import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

const ADVANCED = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced';
const PERSONALIZE = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize';

async function read(key: string, name: string): Promise<string> {
  return (await powershell(`(Get-ItemProperty -LiteralPath '${key}' -Name '${name}' -ErrorAction SilentlyContinue).'${name}'`)).output.trim();
}

describe('windows-settings integration tests', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  // The settings are left as they are by destroy: put the machine's own values back afterwards
  beforeAll(async () => {
    await powershell(`reg export 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Explorer\\Advanced' "$env:TEMP\\codify-advanced.reg" /y; reg export 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' "$env:TEMP\\codify-personalize.reg" /y; reg export 'HKCU\\Control Panel\\Keyboard' "$env:TEMP\\codify-keyboard.reg" /y`);
  });

  afterAll(async () => {
    await powershell('reg import "$env:TEMP\\codify-advanced.reg"; reg import "$env:TEMP\\codify-personalize.reg"; reg import "$env:TEMP\\codify-keyboard.reg"');
  });

  it('Sets and changes settings in the registry', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'windows-settings',
      appsTheme: 'dark',
      showFileExtensions: true,
      showHiddenFiles: true,
      taskbarAlignment: 'left',
      keyRepeatDelay: 0,
    }], {
      // destroy mode never: the settings stay
      skipUninstall: true,
      validateApply: async () => {
        expect(await read(PERSONALIZE, 'AppsUseLightTheme')).toBe('0');
        expect(await read(ADVANCED, 'HideFileExt')).toBe('0');
        expect(await read(ADVANCED, 'Hidden')).toBe('1');
        expect(await read(ADVANCED, 'TaskbarAl')).toBe('0');
        expect(await read('HKCU:\\Control Panel\\Keyboard', 'KeyboardDelay')).toBe('0');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'windows-settings',
          appsTheme: 'light',
          showFileExtensions: false,
          showHiddenFiles: true,
          taskbarAlignment: 'center',
          keyRepeatDelay: 2,
        }],
        validateModify: async () => {
          expect(await read(PERSONALIZE, 'AppsUseLightTheme')).toBe('1');
          expect(await read(ADVANCED, 'HideFileExt')).toBe('1');
          expect(await read(ADVANCED, 'TaskbarAl')).toBe('1');
          expect(await read('HKCU:\\Control Panel\\Keyboard', 'KeyboardDelay')).toBe('2');
        },
      },
    });
  });
});
