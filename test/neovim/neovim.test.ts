import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('neovim resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const configDir = path.join(os.homedir(), '.config', 'nvim');

  afterAll(async () => {
    for (const dir of [configDir, path.join(os.homedir(), '.local', 'share', 'nvim'), path.join(os.homedir(), '.local', 'state', 'nvim'), path.join(os.homedir(), '.cache', 'nvim')]) {
      await fs.rm(dir, { recursive: true, force: true });
      for (const suffix of ['.bak', '.bak.2', '.bak.3']) {
        await fs.rm(`${dir}${suffix}`, { recursive: true, force: true });
      }
    }
  });

  it('Installs Neovim with a starter config and makes it the default editor', { timeout: 300000 }, async () => {
    // A config written by hand is moved to nvim.bak before the starter is unpacked
    await fs.mkdir(configDir, { recursive: true });
    await fs.writeFile(path.join(configDir, 'init.lua'), '-- mine\nvim.opt.number = true\n');

    await PluginTester.fullTest(pluginPath, [{
      type: 'neovim',
      starter: 'kickstart',
      defaultEditor: true,
    }], {
      validateApply: async () => {
        const { status, data } = await testSpawn('nvim --version');
        expect(status).toBe(SpawnStatus.SUCCESS);
        const [, major, minor] = /NVIM v(\d+)\.(\d+)/.exec(data)!.map(Number);
        expect(major > 0 || minor >= 11).toBe(true);

        // Neovim starts and quits without a config
        expect(await testSpawn('nvim --headless -u NONE +q')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const init = await fs.readFile(path.join(configDir, 'init.lua'), 'utf8');
        expect(init).toMatch(/kickstart/i);
        expect(await fs.readFile(`${configDir}.bak/init.lua`, 'utf8')).toContain('-- mine');
        await expect(fs.stat(path.join(configDir, '.git'))).rejects.toThrow();

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain('export EDITOR=nvim');
        expect(rc).toContain('export VISUAL=nvim');
        expect((await testSpawn('printenv EDITOR')).data.trim()).toBe('nvim');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'neovim',
          starter: 'lazyvim',
          defaultEditor: false,
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const lazy = await fs.readFile(path.join(configDir, 'lua', 'config', 'lazy.lua'), 'utf8');
          expect(lazy).toContain('LazyVim/LazyVim');
          // The kickstart config is kept as the next backup
          expect(await fs.readFile(`${configDir}.bak.2/init.lua`, 'utf8')).toMatch(/kickstart/i);

          const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
          expect(rc).not.toContain('export EDITOR=nvim');
          expect(rc).not.toContain('export VISUAL=nvim');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('nvim --version')).toMatchObject({ status: SpawnStatus.ERROR });
        // The configuration stays
        expect(await fs.readFile(path.join(configDir, 'lua', 'config', 'lazy.lua'), 'utf8')).toContain('LazyVim/LazyVim');
      },
    });
  });
});
