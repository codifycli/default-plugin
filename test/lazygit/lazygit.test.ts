import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

async function configFile(): Promise<string> {
  const { data } = await testSpawn('lazygit --print-config-dir');
  const dir = data.split('\n').map((l) => l.trim()).reverse().find((l) => l.startsWith('/'));
  expect(dir).toBeDefined();
  return path.join(dir!, 'config.yml');
}

describe('lazygit resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  let file = '';

  it('Installs lazygit and merges its settings into config.yml', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'lazygit',
      config: {
        gui: { nerdFontsVersion: '3', showFileTree: true },
        os: { editPreset: 'vscode' },
      },
    }], {
      validateApply: async () => {
        expect(await testSpawn('lazygit --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        file = await configFile();
        const contents = await fs.readFile(file, 'utf8');
        expect(contents).toContain('nerdFontsVersion: "3"');
        expect(contents).toContain('editPreset: vscode');

        // A setting the user wrote by hand, which Codify must keep
        await fs.writeFile(file, `# my own settings\n${contents}git:\n  autoFetch: false\n`);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'lazygit',
          config: {
            gui: { nerdFontsVersion: '3', showFileTree: false },
          },
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const contents = await fs.readFile(file, 'utf8');
          expect(contents).toContain('showFileTree: false');
          // Taken out of the config: no longer managed, so it stays
          expect(contents).toContain('editPreset: vscode');
          expect(contents).toContain('# my own settings');
          expect(contents).toContain('autoFetch: false');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('lazygit --version')).toMatchObject({ status: SpawnStatus.ERROR });

        const contents = await fs.readFile(file, 'utf8');
        expect(contents).not.toContain('nerdFontsVersion');
        expect(contents).toContain('autoFetch: false');
      },
    });
  });

  afterAll(async () => {
    if (file) {
      await fs.rm(file, { force: true });
    }

    if ((await testSpawn('lazygit --version')).status === SpawnStatus.SUCCESS) {
      await PluginTester.uninstall(pluginPath, [{ type: 'lazygit' }]);
    }
  }, 120_000);
});
