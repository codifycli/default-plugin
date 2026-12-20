import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('file integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const file = path.join(os.homedir(), 'codify-test', 'settings.txt');

  it('Creates, rewrites and deletes a file under the profile folder', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'file', path: '~/codify-test/settings.txt', contents: 'a=1\n' }], {
      validateApply: async () => {
        expect(await fs.readFile(file, 'utf8')).toBe('a=1\n');
      },
      testModify: {
        modifiedConfigs: [{ type: 'file', path: '~/codify-test/settings.txt', contents: 'a=2\n' }],
        validateModify: async () => {
          expect(await fs.readFile(file, 'utf8')).toBe('a=2\n');
        },
      },
      validateDestroy: async () => {
        await expect(fs.access(file)).rejects.toThrow();
      },
    });
  });
});
