import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parse } from 'yaml';

const HERMES_HOME = path.join(os.homedir(), '.hermes');

async function readConfig(): Promise<Record<string, any>> {
  return parse(await fs.readFile(path.join(HERMES_HOME, 'config.yaml'), 'utf8')) ?? {};
}

async function readEnv(): Promise<string> {
  return fs.readFile(path.join(HERMES_HOME, '.env'), 'utf8').catch(() => '');
}

describe('hermes-agent resource integration tests', { timeout: 900_000 }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs hermes and manages config, MCP servers and .env', async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'hermes-agent',
      config: {
        model: { provider: 'openrouter', default: 'anthropic/claude-opus-4.6' },
        timezone: 'America/New_York',
        approvals: { mode: 'manual' },
      },
      mcpServers: [
        { name: 'codify-test-fs', command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', '/tmp'] },
      ],
      env: { CODIFY_TEST_KEY: 'first value' },
    }], {
      validateApply: async () => {
        const { status, data } = await testSpawn('hermes --version');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data.length).toBeGreaterThan(0);

        const config = await readConfig();
        expect(config.model).toEqual({ provider: 'openrouter', default: 'anthropic/claude-opus-4.6' });
        expect(config.timezone).toBe('America/New_York');
        expect(config.approvals).toEqual({ mode: 'manual' });
        expect(config.mcp_servers['codify-test-fs'].command).toBe('npx');
        // Keys the installer wrote and the config doesn't declare stay
        expect(config.terminal).toBeDefined();

        expect(await readEnv()).toContain('CODIFY_TEST_KEY="first value"');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'hermes-agent',
          config: {
            model: { provider: 'openrouter', default: 'anthropic/claude-sonnet-4.6' },
            approvals: { mode: 'smart' },
          },
          mcpServers: [
            { name: 'codify-test-remote', url: 'https://mcp.example.com/mcp' },
          ],
          env: { CODIFY_TEST_KEY: 'second' },
        }],
        validateModify: async () => {
          const config = await readConfig();
          expect(config.model.default).toBe('anthropic/claude-sonnet-4.6');
          expect(config.approvals.mode).toBe('smart');
          // Without state Codify only manages what the config declares: the timezone and the server the first
          // config had are no longer declared, so they stay (the README's "keys you don't declare stay")
          expect(config.timezone).toBe('America/New_York');
          expect(config.mcp_servers['codify-test-fs'].command).toBe('npx');
          expect(config.mcp_servers['codify-test-remote'].url).toBe('https://mcp.example.com/mcp');
          expect(await readEnv()).toContain('CODIFY_TEST_KEY=second');
        },
      },
      validateDestroy: async () => {
        const { status } = await testSpawn('command -v hermes');
        expect(status).toBe(SpawnStatus.ERROR);
        await expect(fs.access(path.join(os.homedir(), '.local', 'bin', 'hermes'))).rejects.toThrow();

        // ~/.hermes is kept, without what the config declared
        const config = await readConfig();
        expect(config.model).toBeUndefined();
        expect(config.mcp_servers?.['codify-test-remote']).toBeUndefined();
        expect(await readEnv()).not.toContain('CODIFY_TEST_KEY');
      },
    });
  });

  afterAll(async () => {
    await testSpawn('hermes uninstall --yes --full');
    await fs.rm(HERMES_HOME, { recursive: true, force: true });
    await fs.rm(path.join(os.homedir(), '.local', 'bin', 'hermes'), { force: true });
  }, 120_000);
});
