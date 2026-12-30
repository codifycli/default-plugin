import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

describe('vscode integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const codeCmd = path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'Microsoft VS Code', 'bin', 'code.cmd');
  const settingsFile = path.join(process.env.APPDATA ?? '', 'Code', 'User', 'settings.json');

  it('Installs VS Code with extensions and settings, then removes it', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'vscode',
      extensions: ['editorconfig.editorconfig'],
      settings: { 'editor.tabSize': 3 },
    }], {
      validateApply: async () => {
        await fs.access(codeCmd);
        const { output } = await powershell(`& '${codeCmd}' --list-extensions`);
        expect(output.toLowerCase()).toContain('editorconfig.editorconfig');
        expect(JSON.parse(await fs.readFile(settingsFile, 'utf8'))['editor.tabSize']).toBe(3);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'vscode',
          extensions: ['editorconfig.editorconfig', 'streetsidesoftware.code-spell-checker'],
          settings: { 'editor.tabSize': 4 },
        }],
        validateModify: async () => {
          const { output } = await powershell(`& '${codeCmd}' --list-extensions`);
          expect(output.toLowerCase()).toContain('streetsidesoftware.code-spell-checker');
          expect(JSON.parse(await fs.readFile(settingsFile, 'utf8'))['editor.tabSize']).toBe(4);
        },
      },
      validateDestroy: async () => {
        await expect(fs.access(codeCmd)).rejects.toThrow();
      },
    });
  });

  it('Installs a named list of extensions into VS Code', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'vscode' },
      { type: 'vscode-extensions', name: 'spelling', extensions: ['streetsidesoftware.code-spell-checker'] },
    ], {
      validateApply: async () => {
        const { output } = await powershell(`& '${codeCmd}' --list-extensions`);
        expect(output.toLowerCase()).toContain('streetsidesoftware.code-spell-checker');
      },
    });
  });
});
