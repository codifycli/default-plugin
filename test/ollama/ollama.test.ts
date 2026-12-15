import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

describe('Ollama resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can install ollama', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(
      pluginPath,
      [{ type: 'ollama' }],
      {
        validateApply: async () => {
          expect(await testSpawn('which ollama')).toMatchObject({ status: SpawnStatus.SUCCESS });

          if (Utils.isMacOS()) {
            // Service should be running
            const serviceCheck = await testSpawn('brew services list');
            expect(serviceCheck.data).toContain('ollama');
          }
        },
        validateDestroy: async () => {
          expect(await testSpawn('which ollama')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      }
    );
  });

  it('Can install ollama and pull a model', { timeout: 600_000 }, async () => {
    // Use a small model to keep the test fast
    const smallModel = 'smollm:135m';

    await PluginTester.fullTest(
      pluginPath,
      [{ type: 'ollama', models: [smallModel] }],
      {
        validateApply: async () => {
          expect(await testSpawn('which ollama')).toMatchObject({ status: SpawnStatus.SUCCESS });

          const listResult = await testSpawn('ollama list');
          expect(listResult.status).toBe(SpawnStatus.SUCCESS);
          expect(listResult.data).toContain('smollm');
        },
        validateDestroy: async () => {
          expect(await testSpawn('which ollama')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      }
    );
  });

  it('Can import a GGUF model from Hugging Face and change its system prompt', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(
      pluginPath,
      [
        { type: 'huggingface-cli' },
        {
          type: 'ollama',
          huggingfaceModels: [{
            repo: 'bartowski/SmolLM2-135M-Instruct-GGUF',
            name: 'codify-smol-gguf',
            systemPrompt: 'You are a pirate.',
            contextLength: 4096,
          }],
        },
      ],
      {
        validateApply: async () => {
          const show = await testSpawn('ollama show codify-smol-gguf --modelfile');
          expect(show.status).toBe(SpawnStatus.SUCCESS);
          expect(show.data).toContain('You are a pirate.');
          expect(show.data).toContain('num_ctx 4096');
          // The download folder is cleaned up
          expect(await testSpawn('ls ~/.cache/codify/huggingface/bartowski--SmolLM2-135M-Instruct-GGUF')).toMatchObject({ status: SpawnStatus.ERROR });
        },
        testModify: {
          // Only the changed config: PluginTester expects every modify plan to be a modify, and huggingface-cli is
          // unchanged (a noop). It's still uninstalled at the end, with the configs of the first apply.
          modifiedConfigs: [
            {
              type: 'ollama',
              huggingfaceModels: [{
                repo: 'bartowski/SmolLM2-135M-Instruct-GGUF',
                name: 'codify-smol-gguf',
                systemPrompt: 'You are a librarian.',
                contextLength: 4096,
              }],
            },
          ],
          validateModify: async () => {
            const show = await testSpawn('ollama show codify-smol-gguf --modelfile');
            expect(show.data).toContain('You are a librarian.');
            expect(show.data).not.toContain('You are a pirate.');
          },
        },
        validateDestroy: async () => {
          expect(await testSpawn('which ollama')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      }
    );
  });

  it('Can import a full fine-tune in safetensors from Hugging Face', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(
      pluginPath,
      [
        { type: 'huggingface-cli' },
        // Ollama quantizes safetensors only with MLX (macOS). On Linux the q8_0 goes through llama.cpp, run with uv
        { type: 'uv' },
        {
          type: 'ollama',
          huggingfaceModels: [{
            repo: 'HuggingFaceTB/SmolLM2-135M-Instruct',
            name: 'codify-smol-safetensors',
            quantization: 'q8_0',
          }],
        },
      ],
      {
        validateApply: async () => {
          const run = await testSpawn('ollama run codify-smol-safetensors "Say hi"');
          expect(run.status).toBe(SpawnStatus.SUCCESS);
        },
        validateDestroy: async () => {
          expect(await testSpawn('which ollama')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      }
    );
  });

  afterAll(async () => {
    // Best-effort cleanup in case tests left ollama installed
    if (Utils.isMacOS()) {
      await testSpawn('brew services stop ollama');
      await testSpawn('brew uninstall ollama');
    } else {
      await testSpawn('systemctl stop ollama', { requiresRoot: true });
      await testSpawn('rm -f /usr/local/bin/ollama', { requiresRoot: true });
    }
  }, 60_000);
});
