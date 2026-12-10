import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

describe('mise-tool resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs a tool with options and changes its versions', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'mise' },
      { type: 'mise-tool', name: 'ripgrep', tool: 'github:BurntSushi/ripgrep', versions: ['14'], options: { bin: 'rg' } },
      { type: 'mise-tool', name: 'node', tool: 'node', versions: ['lts'] },
    ], {
      // Uninstalled below: the tools have to go before mise, and fullTest would uninstall the modified config last
      skipUninstall: true,
      validateApply: async () => {
        expect(await testSpawn('rg --version')).toMatchObject({
          status: SpawnStatus.SUCCESS,
          data: expect.stringContaining('ripgrep 14.'),
        });
        expect(await testSpawn('node --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const { data: config } = await testSpawn('cat ~/.config/mise/config.toml');
        expect(config).toContain('"github:BurntSushi/ripgrep" = { version = "14", bin = "rg" }');
        expect(config).toContain('node = "lts"');
      },
      testModify: {
        // A second version, put first so it becomes the default. The options stay on both.
        // Only the resources that change: the modify phase rejects noop plans. The others are still uninstalled at the end.
        modifiedConfigs: [
          { type: 'mise-tool', name: 'ripgrep', tool: 'github:BurntSushi/ripgrep', versions: ['15', '14'], options: { bin: 'rg' } },
        ],
        validateModify: async () => {
          expect(await testSpawn('rg --version')).toMatchObject({
            status: SpawnStatus.SUCCESS,
            data: expect.stringContaining('ripgrep 15.'),
          });

          const { data: config } = await testSpawn('cat ~/.config/mise/config.toml');
          expect(config).toContain('{ version = "15", bin = "rg" }, { version = "14", bin = "rg" }');
        },
      },
    });

    await PluginTester.uninstall(pluginPath, [
      { type: 'mise-tool', name: 'ripgrep', tool: 'github:BurntSushi/ripgrep', versions: ['15', '14'], options: { bin: 'rg' } },
      { type: 'mise-tool', name: 'node', tool: 'node', versions: ['lts'] },
      { type: 'mise' },
    ]);
    expect(await testSpawn('mise --version')).toMatchObject({ status: SpawnStatus.ERROR });
  });

  afterAll(async () => {
    const { status } = await testSpawn('mise --version');
    if (status === SpawnStatus.SUCCESS) {
      await PluginTester.uninstall(pluginPath, [{ type: 'mise' }]);
    }

    await testSpawn('rm -rf ~/.config/mise');
  }, 120_000);
});
