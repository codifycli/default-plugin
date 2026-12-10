import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/plugin-core';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';

import { TestUtils } from '../test-utils.js';

const DATA_DIR = TestUtils.isMacOS()
  ? path.join(os.homedir(), 'Library', 'Application Support', 'Sublime Text')
  : path.join(os.homedir(), '.config', 'sublime-text');
const USER_DIR = path.join(DATA_DIR, 'Packages', 'User');

// Package Control writes these files as JSON, without comments
async function readJson(file: string): Promise<Record<string, any>> {
  return JSON.parse(await fs.readFile(path.join(USER_DIR, file), 'utf8'));
}

describe('Sublime Text resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs Sublime Text with packages and settings', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      {
        type: 'sublime-text',
        packages: ['A File Icon', 'GitGutter'],
        settings: { font_size: 14, tab_size: 2 },
      },
    ], {
      validateApply: async () => {
        expect((await testSpawn('which subl')).status).toBe(SpawnStatus.SUCCESS);

        await fs.access(path.join(DATA_DIR, 'Installed Packages', 'Package Control.sublime-package'));
        expect((await readJson('Package Control.sublime-settings')).installed_packages)
          .toEqual(['A File Icon', 'GitGutter', 'Package Control']);
        expect(await readJson('Preferences.sublime-settings')).toMatchObject({ font_size: 14, tab_size: 2 });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'sublime-text',
          packages: ['A File Icon', 'LSP'],
          settings: { font_size: 16 },
        }],
        validateModify: async () => {
          // The modify is planned stateless: packages and settings left out of the config stay
          expect((await readJson('Package Control.sublime-settings')).installed_packages)
            .toEqual(['A File Icon', 'GitGutter', 'LSP', 'Package Control']);

          const preferences = await readJson('Preferences.sublime-settings');
          expect(preferences.font_size).toBe(16);
          expect(preferences.tab_size).toBe(2);
        },
      },
      validateDestroy: async () => {
        expect((await testSpawn('which subl')).status).toBe(SpawnStatus.ERROR);
        if (TestUtils.isMacOS()) {
          await expect(fs.access('/Applications/Sublime Text.app')).rejects.toThrow();
        }
      },
    });
  });
});
