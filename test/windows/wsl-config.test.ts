import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/** Only edits %USERPROFILE%\.wslconfig: WSL itself doesn't have to be installed */
describe('wsl-config integration tests', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const file = path.join(os.homedir(), '.wslconfig');
  let original: null | string = null;

  beforeAll(async () => {
    original = await fs.readFile(file, 'utf8').catch(() => null);
    // A key and a comment Codify doesn't manage, kept through every step
    await fs.writeFile(file, '# my settings\n[wsl2]\nkernelCommandLine=quiet\n', 'utf8');
  });

  afterAll(async () => {
    await (original === null ? fs.rm(file, { force: true }) : fs.writeFile(file, original, 'utf8'));
  });

  it('Sets, changes and removes .wslconfig keys', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'wsl-config',
      wsl2: { memory: '4GB', processors: 2 },
      experimental: { sparseVhd: true },
    }], {
      validateApply: async () => {
        const text = await fs.readFile(file, 'utf8');
        expect(text).toContain('# my settings');
        expect(text).toContain('kernelCommandLine=quiet');
        expect(text).toContain('memory=4GB');
        expect(text).toContain('processors=2');
        expect(text).toContain('[experimental]\nsparseVhd=true');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'wsl-config',
          wsl2: { memory: '6GB', processors: 2, networkingMode: 'mirrored' },
          experimental: { sparseVhd: true },
        }],
        validateModify: async () => {
          const text = await fs.readFile(file, 'utf8');
          expect(text).toContain('memory=6GB');
          expect(text).toContain('networkingMode=mirrored');
        },
      },
      validateDestroy: async () => {
        const text = await fs.readFile(file, 'utf8');
        expect(text).toContain('kernelCommandLine=quiet');
        expect(text).not.toContain('memory=');
        expect(text).not.toContain('[experimental]');
      },
    });
  });
});
