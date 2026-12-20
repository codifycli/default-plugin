import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/schemas';
import os from 'node:os';
import { describe, expect, it } from 'vitest';
import path from 'node:path';

describe('lm-studio resource integration tests', { timeout: 1_800_000 }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs LM Studio and downloads models', async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'lm-studio',
      models: ['qwen/qwen3-0.6b'],
      ...(os.platform() === 'darwin' && os.arch() === 'arm64' ? { app: true } : {}),
    }], {
      validateApply: async () => {
        const { status, data } = await testSpawn('lms ls');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data.toLowerCase()).toContain('qwen/qwen3-0.6b');

        if (os.platform() === 'darwin' && os.arch() === 'arm64') {
          expect((await testSpawn('test -d "/Applications/LM Studio.app"')).status).toBe(SpawnStatus.SUCCESS);
        }
      },
      testModify: {
        modifiedConfigs: [{
          type: 'lm-studio',
          models: ['qwen/qwen3-0.6b', 'qwen/qwen3-1.7b'],
        }],
        validateModify: async () => {
          const { data } = await testSpawn('lms ls');
          expect(data.toLowerCase()).toContain('qwen/qwen3-1.7b');
        },
      },
      validateDestroy: async () => {
        const { status } = await testSpawn('command -v lms');
        expect(status).toBe(SpawnStatus.ERROR);
      },
    });
  });
});
