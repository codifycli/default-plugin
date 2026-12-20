import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

describe('git integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs Git for Windows and sets the identity', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'git',
      username: 'Codify Test',
      email: 'test@example.com',
    }], {
      // Runners already have Git for Windows, which other steps need: only the identity is removed
      skipUninstall: true,
      validateApply: async () => {
        expect((await powershell('git --version')).output).toContain('git version');
        expect((await powershell('git config --global user.name')).output.trim()).toBe('Codify Test');
        expect((await powershell('git config --global user.email')).output.trim()).toBe('test@example.com');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'git',
          username: 'Codify O\'Test',
          email: 'test@example.com',
        }],
        validateModify: async () => {
          expect((await powershell('git config --global user.name')).output.trim()).toBe('Codify O\'Test');
        },
      },
    });
  });
});
