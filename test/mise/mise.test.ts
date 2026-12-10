import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

describe('mise resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs mise and manages global tools', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      {
        type: 'mise',
        tools: ['node@20', 'jq@1.7.1'],
        settings: { experimental: true },
      },
    ], {
      validateApply: async () => {
        expect(await testSpawn('mise --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        // The release binary from mise.run, on macOS too (not Homebrew's build)
        expect(await testSpawn('which mise')).toMatchObject({
          status: SpawnStatus.SUCCESS,
          data: expect.stringContaining('/.local/bin/mise'),
        });
        expect(await testSpawn('node --version')).toMatchObject({
          status: SpawnStatus.SUCCESS,
          data: expect.stringContaining('v20.'),
        });
        expect(await testSpawn('jq --version')).toMatchObject({
          status: SpawnStatus.SUCCESS,
          data: expect.stringContaining('jq-1.7.1'),
        });

        const { data: config } = await testSpawn('cat ~/.config/mise/config.toml');
        expect(config).toContain('node = "20"');

        const { data: experimental } = await testSpawn('mise settings get experimental');
        expect(experimental.trim()).toBe('true');
      },
      testModify: {
        // Changing the version of a tool adds the new one before removing the old one: node@20 must not take
        // node@22 out of the config with it. Also adds a second version of jq.
        modifiedConfigs: [{
          type: 'mise',
          tools: ['node@22', 'jq@1.7.1', 'jq@1.8.0'],
          settings: { experimental: true, jobs: 2 },
        }],
        validateModify: async () => {
          expect(await testSpawn('node --version')).toMatchObject({
            status: SpawnStatus.SUCCESS,
            data: expect.stringContaining('v22.'),
          });

          const { data: config } = await testSpawn('cat ~/.config/mise/config.toml');
          expect(config).toContain('node = "22"');
          expect(config).not.toContain('"20"');
          expect(config).toMatch(/jq = \["1\.7\.1", "1\.8\.0"\]/);

          const { data: jobs } = await testSpawn('mise settings get jobs');
          expect(jobs.trim()).toBe('2');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('mise --version')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('grep -q "mise activate" ~/.zshrc ~/.bashrc')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  afterAll(async () => {
    const { status } = await testSpawn('mise --version');
    if (status === SpawnStatus.SUCCESS) {
      await PluginTester.uninstall(pluginPath, [{ type: 'mise' }]);
    }

    await testSpawn('rm -rf ~/.config/mise');
  }, 120_000);
});
