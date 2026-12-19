import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('tmux resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const conf = path.join(os.homedir(), '.tmux.conf');
  const plugins = path.join(os.homedir(), '.tmux', 'plugins');

  it('Installs tmux, writes its settings and installs plugins with TPM', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'tmux',
      prefix: 'C-a',
      mouse: true,
      baseIndex: 1,
      historyLimit: 50000,
      plugins: ['tmux-plugins/tmux-sensible'],
    }], {
      validateApply: async () => {
        expect(await testSpawn('tmux -V')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const contents = await fs.readFile(conf, 'utf8');
        expect(contents).toContain('set -g prefix C-a');
        expect(contents).toContain('set -g mouse on');
        expect(contents).toContain("set -g @plugin 'tmux-plugins/tmux-sensible'");

        await expect(fs.access(path.join(plugins, 'tpm', 'tpm'))).resolves.toBeUndefined();
        await expect(fs.access(path.join(plugins, 'tmux-sensible'))).resolves.toBeUndefined();

        // tmux itself reads the settings: start a detached session and ask it
        try {
          expect(await testSpawn('tmux new-session -d -s codify-test')).toMatchObject({ status: SpawnStatus.SUCCESS });
          expect((await testSpawn('tmux show-options -gv prefix')).data.trim()).toBe('C-a');
          expect((await testSpawn('tmux show-options -gv base-index')).data.trim()).toBe('1');
          expect((await testSpawn('tmux show-options -gv history-limit')).data.trim()).toBe('50000');
        } finally {
          await testSpawn('tmux kill-server');
        }
      },
      testModify: {
        modifiedConfigs: [{
          type: 'tmux',
          prefix: 'C-Space',
          mouse: false,
          baseIndex: 1,
          historyLimit: 50000,
          viMode: true,
          plugins: ['tmux-plugins/tmux-resurrect'],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const contents = await fs.readFile(conf, 'utf8');
          expect(contents).toContain('set -g prefix C-Space');
          expect(contents).toContain('set -g mouse off');
          expect(contents).toContain('setw -g mode-keys vi');
          expect(contents).not.toContain('tmux-sensible');
          expect(contents.match(/>>> codify tmux/g)).toHaveLength(1);

          await expect(fs.access(path.join(plugins, 'tmux-resurrect'))).resolves.toBeUndefined();
          await expect(fs.access(path.join(plugins, 'tmux-sensible'))).rejects.toThrow();
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('which tmux')).toMatchObject({ status: SpawnStatus.ERROR });
        const contents = await fs.readFile(conf, 'utf8').catch(() => '');
        expect(contents).not.toContain('codify tmux');
        await expect(fs.access(path.join(plugins, 'tpm'))).rejects.toThrow();
        await expect(fs.access(path.join(plugins, 'tmux-resurrect'))).rejects.toThrow();
      },
    });
  });
});
