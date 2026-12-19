import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Hugging Face CLI integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can install and uninstall hf', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'huggingface-cli' },
    ], {
      validateApply: async () => {
        expect(await testSpawn('hf version')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      validateDestroy: async () => {
        expect(await testSpawn('which hf')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it.skipIf(!process.env.HF_TOKEN)('Can sign in with a token', { timeout: 300_000 }, async () => {
    // hf prefers HF_TOKEN over the saved login, so hide it from the commands below.
    const token = process.env.HF_TOKEN!;
    delete process.env.HF_TOKEN;

    try {
      await PluginTester.fullTest(pluginPath, [
        { type: 'huggingface-cli' },
        { type: 'huggingface-cli-auth', token },
      ], {
        validateApply: async () => {
          expect(await testSpawn('hf auth whoami')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
        validateDestroy: async () => {
          expect(await testSpawn('which hf')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      });
    } finally {
      process.env.HF_TOKEN = token;
    }
  });
});
