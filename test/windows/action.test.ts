import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('action integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const marker = path.join(os.homedir(), 'codify-action-test.txt');

  it('Runs a PowerShell action when its condition fails', { timeout: 300_000 }, async () => {
    await fs.rm(marker, { force: true });
    await PluginTester.fullTest(pluginPath, [{
      type: 'action',
      condition: `if (-not (Test-Path '${marker}')) { exit 1 }`,
      action: `Set-Content -LiteralPath '${marker}' -Value 'done'`,
    }], {
      skipUninstall: true,
      // action can't be imported
      skipImport: true,
      validateApply: async () => {
        expect((await fs.readFile(marker, 'utf8')).trim()).toBe('done');
      },
    });

    await fs.rm(marker, { force: true });
  });
});
