import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

/** Runs a command in a PowerShell that loads the profiles, like a new window */
async function withProfile(command: string): Promise<string> {
  return (await powershell(`Set-ExecutionPolicy -Scope Process Bypass -Force; . $PROFILE.CurrentUserAllHosts; ${command}`)).output;
}

describe('alias and aliases integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Adds, changes and removes an alias that takes arguments', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'alias', alias: 'codifyecho', value: 'Write-Output hello' }], {
      // alias can't be imported (aliases can)
      skipImport: true,
      validateApply: async () => {
        expect(await withProfile('codifyecho world')).toContain('hello\r\nworld');
      },
      testModify: {
        modifiedConfigs: [{ type: 'alias', alias: 'codifyecho', value: 'Write-Output bye' }],
        validateModify: async () => {
          expect(await withProfile('codifyecho')).toContain('bye');
        },
      },
      validateDestroy: async () => {
        expect(await withProfile('Get-Command codifyecho -ErrorAction SilentlyContinue')).not.toContain('codifyecho');
      },
    });
  });

  it('Replaces a built in PowerShell alias', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'aliases',
      aliases: [{ alias: 'gp', value: 'Write-Output pushed' }, { alias: 'codifyb', value: 'Write-Output b' }],
    }], {
      validateApply: async () => {
        expect(await withProfile('gp')).toContain('pushed');
        expect(await withProfile('codifyb')).toContain('b');
      },
    });
  });
});
