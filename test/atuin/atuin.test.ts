import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('atuin resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs Atuin, hooks it into the shell and writes its settings', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'atuin',
      settings: {
        bind_up_arrow: false,
        style: 'full',
        inline_height: 20,
      },
    }], {
      validateApply: async () => {
        expect(await testSpawn('atuin --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain(`eval "$(atuin init ${TestUtils.getShell()})"`);

        const { status, data } = await testSpawn('atuin config print');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data).toContain('bind_up_arrow = false');
        expect(data).toContain('style = "full"');
        expect(data).toContain('inline_height = 20');

        // The hook records commands: a new shell has the atuin functions loaded
        expect(await testSpawn('atuin history list --cmd-only | tail -1')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'atuin',
          settings: {
            bind_up_arrow: false,
            style: 'compact',
            enter_accept: false,
          },
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const { data } = await testSpawn('atuin config print');
          expect(data).toContain('style = "compact"');
          expect(data).toContain('enter_accept = false');

          const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
          expect(rc.match(/atuin init/g)).toHaveLength(1);
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('atuin --version')).toMatchObject({ status: SpawnStatus.ERROR });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('atuin init');
      },
    });
  });
});
