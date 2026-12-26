import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { mcpConfigPaths, settingsPath } from '../../src/resources/antigravity-cli/antigravity-utils.js';

const MCP_FILE = mcpConfigPaths().current;
const SETTINGS_FILE = settingsPath();

async function readJson(file: string): Promise<Record<string, any>> {
  return JSON.parse(await fs.readFile(file, 'utf8'));
}

describe('antigravity-cli resource integration tests', { timeout: 900_000 }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs the Antigravity CLI and manages its settings and MCP servers', async () => {
    // A server and a setting the config doesn't declare, which must survive every step
    await fs.mkdir(path.dirname(MCP_FILE), { recursive: true });
    await fs.writeFile(MCP_FILE, JSON.stringify({ mcpServers: { mine: { command: 'my-server' } } }));
    await fs.mkdir(path.dirname(SETTINGS_FILE), { recursive: true });
    await fs.writeFile(SETTINGS_FILE, JSON.stringify({ enableTerminalSandbox: true }));

    await PluginTester.fullTest(pluginPath, [{
      type: 'antigravity-cli',
      settings: { permissions: { allow: ['read_file'] } },
      mcpServers: {
        playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
      },
    }], {
      validateApply: async () => {
        const { status } = await testSpawn('agy --version');
        expect(status).toBe(SpawnStatus.SUCCESS);
        await fs.access(path.join(os.homedir(), '.local', 'bin', 'agy'));

        const mcp = await readJson(MCP_FILE);
        expect(mcp.mcpServers).toMatchObject({
          mine: { command: 'my-server' },
          playwright: { command: 'npx', args: ['-y', '@playwright/mcp@latest'] },
        });

        const settings = await readJson(SETTINGS_FILE);
        expect(settings).toMatchObject({ enableTerminalSandbox: true, permissions: { allow: ['read_file'] } });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'antigravity-cli',
          settings: { permissions: { deny: ['run_command'] } },
          mcpServers: {
            remote: { serverUrl: 'https://mcp.example.com/mcp/' },
          },
        }],
        validateModify: async () => {
          const mcp = await readJson(MCP_FILE);
          expect(mcp.mcpServers.remote).toEqual({ serverUrl: 'https://mcp.example.com/mcp/' });
          // Without state Codify only manages what the config declares: a server the first config had and this one
          // doesn't is no longer managed, so it stays (the README's "servers you added yourself stay")
          expect(mcp.mcpServers.playwright).toEqual({ command: 'npx', args: ['-y', '@playwright/mcp@latest'] });
          expect(mcp.mcpServers.mine).toEqual({ command: 'my-server' });

          const settings = await readJson(SETTINGS_FILE);
          expect(settings.permissions).toEqual({ deny: ['run_command'] });
          expect(settings.enableTerminalSandbox).toBe(true);
        },
      },
      validateDestroy: async () => {
        await expect(fs.access(path.join(os.homedir(), '.local', 'bin', 'agy'))).rejects.toThrow();

        // The declared server and setting are taken out; the rest of each file stays
        const mcp = await readJson(MCP_FILE);
        expect(mcp.mcpServers.remote).toBeUndefined();
        expect(mcp.mcpServers.mine).toEqual({ command: 'my-server' });

        const settings = await readJson(SETTINGS_FILE);
        expect(settings.permissions).toBeUndefined();
        expect(settings.enableTerminalSandbox).toBe(true);
      },
    });

    await fs.rm(MCP_FILE, { force: true });
    await fs.rm(SETTINGS_FILE, { force: true });
  });
});
