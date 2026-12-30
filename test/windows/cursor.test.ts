import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('cursor integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const installDir = path.join(process.env.LOCALAPPDATA ?? '', 'Programs', 'cursor');
  const settingsFile = path.join(process.env.APPDATA ?? '', 'Cursor', 'User', 'settings.json');
  const mcpFile = path.join(os.homedir(), '.cursor', 'mcp.json');

  it('Installs Cursor with settings and an MCP server, then removes it', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'cursor',
      settings: { 'editor.tabSize': 3 },
      mcpServers: { linear: { url: 'https://mcp.linear.app/sse' } },
    }], {
      validateApply: async () => {
        await fs.access(installDir);
        expect(JSON.parse(await fs.readFile(settingsFile, 'utf8'))['editor.tabSize']).toBe(3);
        expect(JSON.parse(await fs.readFile(mcpFile, 'utf8')).mcpServers.linear.url).toBe('https://mcp.linear.app/sse');
      },
      validateDestroy: async () => {
        await expect(fs.access(path.join(installDir, 'Cursor.exe'))).rejects.toThrow();
      },
    });
  });
});
