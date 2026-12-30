import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('browser integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const firefox = [
    path.join(process.env.ProgramFiles ?? '', 'Mozilla Firefox', 'firefox.exe'),
    path.join(process.env.LOCALAPPDATA ?? '', 'Mozilla Firefox', 'firefox.exe'),
  ];

  async function anyExists(paths: string[]): Promise<boolean> {
    const found = await Promise.all(paths.map((p) => fs.access(p).then(() => true, () => false)));
    return found.includes(true);
  }

  it('Installs and removes Firefox', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'firefox' }], {
      validateApply: async () => {
        expect(await anyExists(firefox)).toBe(true);
      },
      validateDestroy: async () => {
        expect(await anyExists(firefox)).toBe(false);
      },
    });
  });

  it('Finds Edge, which comes with Windows', { timeout: 300_000 }, async () => {
    const edge = path.join(process.env['ProgramFiles(x86)']!, 'Microsoft', 'Edge', 'Application', 'msedge.exe');
    await PluginTester.fullTest(pluginPath, [{ type: 'microsoft-edge' }], {
      // Edge can't be uninstalled from Windows: destroying it is refused
      skipUninstall: true,
      validateApply: async () => {
        await fs.access(edge);
      },
    });
  });
});
