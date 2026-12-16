import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('fzf resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs fzf, adds its key bindings and writes its settings', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'fzf',
      defaultOptions: '--height 40% --layout reverse',
      ctrlTOptions: '--preview \'cat {}\'',
    }], {
      validateApply: async () => {
        const { status, data } = await testSpawn('fzf --version');
        expect(status).toBe(SpawnStatus.SUCCESS);
        // The shell integration line needs 0.48+
        const [major, minor] = data.trim().split('.').map(Number);
        expect(major > 0 || minor >= 48).toBe(true);

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain(TestUtils.getShell() === 'zsh' ? 'source <(fzf --zsh)' : 'eval "$(fzf --bash)"');
        expect(rc).toContain('export FZF_DEFAULT_OPTS=\'--height 40% --layout reverse\'');
        expect(rc).toContain(String.raw`export FZF_CTRL_T_OPTS='--preview '\''cat {}'\'''`);

        // The variables reach a new shell exactly as written
        expect((await testSpawn('printenv FZF_CTRL_T_OPTS')).data.trim()).toBe('--preview \'cat {}\'');

        // fzf works without a terminal in filter mode
        const filtered = await testSpawn('printf "apple\\nbanana\\ncherry\\n" | fzf --filter=bnn');
        expect(filtered.data.trim()).toBe('banana');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'fzf',
          defaultOptions: '--height 50% --border',
          ctrlTOptions: '--preview \'cat {}\'',
          defaultCommand: 'find . -type f',
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
          expect(rc).toContain('export FZF_DEFAULT_OPTS=\'--height 50% --border\'');
          expect(rc).not.toContain('--height 40% --layout reverse');
          expect(rc.match(/export FZF_DEFAULT_OPTS=/g)).toHaveLength(1);
          expect((await testSpawn('printenv FZF_DEFAULT_COMMAND')).data.trim()).toBe('find . -type f');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('fzf --version')).toMatchObject({ status: SpawnStatus.ERROR });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toMatch(/fzf --(zsh|bash)/);
        expect(rc).not.toContain('FZF_DEFAULT_OPTS');
        expect(rc).not.toContain('FZF_CTRL_T_OPTS');
      },
    });
  });
});
