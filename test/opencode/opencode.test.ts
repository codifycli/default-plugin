import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const CONFIG_FILE = path.join(os.homedir(), '.config', 'opencode', 'opencode.json');

async function readConfig(): Promise<Record<string, unknown>> {
  return JSON.parse(await fs.readFile(CONFIG_FILE, 'utf8'));
}

describe('opencode resource integration tests', { timeout: 900_000 }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs opencode and manages opencode.json', async () => {
    // A key the config doesn't declare, which must survive every step
    await fs.mkdir(path.dirname(CONFIG_FILE), { recursive: true });
    await fs.writeFile(CONFIG_FILE, JSON.stringify({ shell: 'bash' }));

    await PluginTester.fullTest(pluginPath, [{
      type: 'opencode',
      config: { model: 'ollama/qwen3:8b', default_agent: 'plan', update: 'notify' },
    }], {
      validateApply: async () => {
        const { status, data } = await testSpawn('opencode --version');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data).toMatch(/\d+\.\d+\.\d+/);

        const config = await readConfig();
        expect(config).toMatchObject({ $schema: 'https://opencode.ai/config.json', model: 'ollama/qwen3:8b', default_agent: 'plan', update: 'notify', shell: 'bash' });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'opencode',
          config: { model: 'anthropic/claude-sonnet-5-5', instructions: ['CONTRIBUTING.md'] },
        }],
        validateModify: async () => {
          const config = await readConfig();
          expect(config.model).toBe('anthropic/claude-sonnet-5-5');
          expect(config.instructions).toEqual(['CONTRIBUTING.md']);
          // Without state Codify only manages what the config declares: keys the first config had and this one
          // doesn't are no longer managed, so they stay (the README's "keys you didn't declare stay")
          expect(config.default_agent).toBe('plan');
          expect(config.update).toBe('notify');
          expect(config.shell).toBe('bash');
        },
      },
      validateDestroy: async () => {
        const { status } = await testSpawn('command -v opencode');
        expect(status).toBe(SpawnStatus.ERROR);

        // The declared keys are taken out; the rest of the file stays
        const config = await readConfig();
        expect(config.model).toBeUndefined();
        expect(config.instructions).toBeUndefined();
        expect(config.shell).toBe('bash');
      },
    });

    await fs.rm(CONFIG_FILE, { force: true });
  });
});
