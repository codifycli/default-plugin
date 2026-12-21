import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { parseSettings } from '../../src/resources/zed/zed-settings.js';

const SETTINGS_FILE = path.join(os.homedir(), '.config', 'zed', 'settings.json');

async function readSettings(): Promise<Record<string, unknown>> {
  return parseSettings(await fs.readFile(SETTINGS_FILE, 'utf8'));
}

describe('zed resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs Zed and manages its settings, extensions and MCP servers', { timeout: 900_000 }, async () => {
    // A file like the one Zed writes, with a comment and a setting the config doesn't declare
    await fs.mkdir(path.dirname(SETTINGS_FILE), { recursive: true });
    await fs.writeFile(SETTINGS_FILE, '// My settings\n{\n  "tab_size": 3, // three\n}\n');

    // Zed's data (conversations, extensions), which has to survive the uninstall too
    const dataDirectory = Utils.isMacOS()
      ? path.join(os.homedir(), 'Library', 'Application Support', 'Zed')
      : path.join(os.homedir(), '.local', 'share', 'zed');
    const conversation = path.join(dataDirectory, 'codify-test-conversation');
    await fs.mkdir(dataDirectory, { recursive: true });
    await fs.writeFile(conversation, 'hello');

    await PluginTester.fullTest(pluginPath, [{
      type: 'zed',
      extensions: ['toml'],
      settings: { vim_mode: true, buffer_font_size: 14 },
      mcpServers: { playwright: { command: 'npx', args: ['-y', '@playwright/mcp'] } },
    }], {
      validateApply: async () => {
        const { status, data } = await testSpawn('zed --version');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data).toMatch(/zed.*\d+\.\d+\.\d+/i);

        expect(await readSettings()).toMatchObject({
          tab_size: 3,
          vim_mode: true,
          buffer_font_size: 14,
          auto_install_extensions: { toml: true },
          context_servers: { playwright: { command: 'npx', args: ['-y', '@playwright/mcp'] } },
        });
        expect(await fs.readFile(SETTINGS_FILE, 'utf8')).toContain('// My settings');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'zed',
          extensions: ['toml', 'dockerfile'],
          settings: { vim_mode: false, buffer_font_size: 14 },
          mcpServers: { playwright: { command: 'npx', args: ['-y', '@playwright/mcp', '--headless'] } },
        }],
        validateModify: async () => {
          expect(await readSettings()).toMatchObject({
            tab_size: 3,
            vim_mode: false,
            auto_install_extensions: { toml: true, dockerfile: true },
            context_servers: { playwright: { command: 'npx', args: ['-y', '@playwright/mcp', '--headless'] } },
          });
        },
      },
      validateDestroy: async () => {
        const app = Utils.isMacOS() ? '/Applications/Zed.app' : path.join(os.homedir(), '.local', 'zed.app');
        await expect(fs.stat(app)).rejects.toThrow();

        // The declared keys are taken out, the rest of the file stays
        const settings = await readSettings();
        expect(settings).toMatchObject({ tab_size: 3 });
        expect(settings).not.toHaveProperty('vim_mode');
        expect(settings).not.toHaveProperty('auto_install_extensions.toml');
        expect(settings).not.toHaveProperty('context_servers.playwright');
        expect(await fs.readFile(conversation, 'utf8')).toBe('hello');
      },
    });

    await fs.rm(SETTINGS_FILE, { force: true });
    await fs.rm(conversation, { force: true });
  });
});
