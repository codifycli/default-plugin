import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

async function waitForHttp(url: string, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const { status } = await testSpawn(`curl -sf -o /dev/null "${url}"`);
    if (status === SpawnStatus.SUCCESS) {
      return true;
    }

    await new Promise((resolve) => setTimeout(resolve, 5000));
  }

  return false;
}

describe('Open WebUI integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can install Open WebUI, change its port and uninstall it', { timeout: 1_800_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'uv' },
      { type: 'ollama' },
      { type: 'open-webui' },
    ], {
      // Uninstalled below: open-webui has to go before uv, and fullTest would uninstall the modified config last
      skipUninstall: true,
      validateApply: async () => {
        expect(await testSpawn('which open-webui')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await waitForHttp('http://127.0.0.1:8080/health', 600_000)).toBe(true);
      },
      testModify: {
        // Only the resource that changes: the modify phase rejects noop plans
        modifiedConfigs: [
          { type: 'open-webui', port: 3005 },
        ],
        validateModify: async () => {
          expect(await waitForHttp('http://127.0.0.1:3005/health', 600_000)).toBe(true);
        },
      },
    });

    await PluginTester.uninstall(pluginPath, [
      { type: 'open-webui', port: 3005 },
      { type: 'ollama' },
      { type: 'uv' },
    ]);
    expect(await testSpawn('which open-webui')).toMatchObject({ status: SpawnStatus.ERROR });
  });
});
