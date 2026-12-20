import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

const CHOCO = '& (Join-Path $env:ProgramData \'chocolatey\\bin\\choco.exe\')';

async function installedPackages(): Promise<string> {
  return (await powershell(`${CHOCO} list --limit-output`)).output.toLowerCase();
}

/** Needs an administrator (GitHub's Windows runners are) */
describe('chocolatey integration tests', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs Chocolatey with packages, adds one and uninstalls everything', { timeout: 1_200_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'chocolatey',
      packages: ['jq'],
    }], {
      validateApply: async () => {
        expect((await powershell(`${CHOCO} --version`)).exitCode).toBe(0);
        expect(await installedPackages()).toContain('jq|');
        expect((await powershell('jq --version')).output).toContain('jq-');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'chocolatey',
          packages: ['jq', 'ripgrep'],
        }],
        validateModify: async () => {
          expect(await installedPackages()).toContain('ripgrep|');
        },
      },
      validateDestroy: async () => {
        expect((await powershell('Test-Path -LiteralPath (Join-Path $env:ProgramData \'chocolatey\')')).output.trim()).toBe('False');
        expect((await powershell('[Environment]::GetEnvironmentVariable(\'ChocolateyInstall\', \'Machine\')')).output.trim()).toBe('');
        expect((await powershell('[Environment]::GetEnvironmentVariable(\'Path\', \'Machine\')')).output.toLowerCase()).not.toContain('chocolatey\\bin');
      },
    });
  });
});
