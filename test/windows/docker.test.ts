import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

/** Docker Desktop needs WSL 2 to start, but installing it doesn't: this only checks the install and the uninstall */
describe('docker integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const exe = path.join(process.env.ProgramFiles ?? '', 'Docker', 'Docker', 'Docker Desktop.exe');

  it('Installs and removes Docker Desktop', { timeout: 1_800_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'docker' }], {
      validateApply: async () => {
        await fs.access(exe);
      },
      validateDestroy: async () => {
        await expect(fs.access(exe)).rejects.toThrow();
      },
    });
  });
});
