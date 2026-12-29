import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('onepassword-cli resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs the 1Password CLI with tab completion, removes the completion and uninstalls it', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'onepassword-cli',
      shellCompletion: true,
    }], {
      validateApply: async () => {
        const { status, data } = await testSpawn('op --version');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data).toMatch(/\d+\.\d+\.\d+/);

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain(`op completion ${TestUtils.getShell()}`);
        // The startup file still loads without errors with the completion line in it
        expect(await testSpawn('type op')).toMatchObject({ status: SpawnStatus.SUCCESS });

        if (TestUtils.isLinux()) {
          expect(await fs.readFile('/etc/apt/sources.list.d/1password-cli.sources', 'utf8')).toContain('downloads.1password.com');
        }
      },
      testModify: {
        modifiedConfigs: [{
          type: 'onepassword-cli',
          shellCompletion: false,
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
          expect(rc).not.toContain('op completion');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('op --version')).toMatchObject({ status: SpawnStatus.ERROR });

        if (TestUtils.isLinux()) {
          expect(await fs.access('/etc/apt/sources.list.d/1password-cli.sources').then(() => true, () => false)).toBe(false);
        }
      },
    });
  });
});
