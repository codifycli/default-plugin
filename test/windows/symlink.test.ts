import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

/** Needs Developer Mode or an elevated terminal: Windows refuses to create symbolic links otherwise */
describe('symlink integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const targets = path.join(os.homedir(), 'codify-symlink-targets');

  beforeAll(async () => {
    await fs.mkdir(path.join(targets, 'folder'), { recursive: true });
    await fs.writeFile(path.join(targets, 'file.txt'), 'hello');
  });

  it('Links a file and a folder', { timeout: 300_000 }, async () => {
    const fileLink = path.join(os.homedir(), 'codify-link.txt');
    const folderLink = path.join(os.homedir(), 'codify-link-folder');
    await PluginTester.fullTest(pluginPath, [{
      type: 'symlinks',
      symlinks: [
        { path: fileLink, target: path.join(targets, 'file.txt') },
        { path: folderLink, target: path.join(targets, 'folder') },
      ],
    }], {
      validateApply: async () => {
        expect(await fs.readFile(fileLink, 'utf8')).toBe('hello');
        expect((await fs.stat(folderLink)).isDirectory()).toBe(true);
      },
      validateDestroy: async () => {
        await expect(fs.lstat(fileLink)).rejects.toThrow();
        await expect(fs.lstat(folderLink)).rejects.toThrow();
        expect(await fs.readFile(path.join(targets, 'file.txt'), 'utf8')).toBe('hello');
      },
    });
  });
});
