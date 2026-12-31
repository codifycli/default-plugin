import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

const SCOOP = '& (Join-Path $env:USERPROFILE \'scoop\\shims\\scoop.ps1\')';

async function scoopExport(): Promise<{ apps: Array<{ Name: string }>; buckets: Array<{ Name: string }> }> {
  const { output } = await powershell(`${SCOOP} export`);
  return JSON.parse(output.slice(output.indexOf('{')));
}

describe('scoop integration tests', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs Scoop with a bucket and apps, changes them and uninstalls Scoop', { timeout: 1_200_000 }, async () => {
    // Scoop needs git to add a bucket: the resource installs it with Scoop only when there is none (GitHub's runners have it)
    const hadGit = (await powershell('if (Get-Command git -ErrorAction SilentlyContinue) { \'yes\' }')).output.includes('yes');

    await PluginTester.fullTest(pluginPath, [{
      type: 'scoop',
      apps: ['jq'],
    }], {
      validateApply: async () => {
        const { apps } = await scoopExport();
        expect(apps.map(({ Name }) => Name)).toContain('jq');
        expect((await powershell('jq --version')).output).toContain('jq-');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'scoop',
          buckets: ['extras'],
          apps: ['jq', 'extras/sysinternals'],
        }],
        validateModify: async () => {
          const { apps, buckets } = await scoopExport();
          expect(buckets.map(({ Name }) => Name)).toContain('extras');
          expect(apps.map(({ Name }) => Name)).toContain('sysinternals');
          // git was installed with Scoop to add the bucket, unless the machine had it
          if (hadGit) {
            expect(apps.map(({ Name }) => Name)).not.toContain('git');
          } else {
            expect(apps.map(({ Name }) => Name)).toContain('git');
          }
        },
      },
      validateDestroy: async () => {
        expect((await powershell('Test-Path -LiteralPath (Join-Path $env:USERPROFILE \'scoop\\shims\')')).output.trim()).toBe('False');
        expect((await powershell('[Environment]::GetEnvironmentVariable(\'Path\', \'User\')')).output.toLowerCase()).not.toContain('scoop\\shims');
      },
    });
  });
});
