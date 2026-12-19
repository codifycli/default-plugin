import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../../test-utils.js';

describe('deno resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const denoDir = path.join(os.homedir(), '.deno');

  it('Installs a pinned Deno, upgrades it to latest, then removes it', { timeout: 600000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'deno',
      version: '2.4.5',
    }], {
      validateApply: async () => {
        expect(await testSpawn('deno --version')).toMatchObject({ status: SpawnStatus.SUCCESS, data: expect.stringContaining('deno 2.4.5') });
        expect(await testSpawn('which deno')).toMatchObject({ data: expect.stringContaining('.deno/bin/deno') });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain('export DENO_INSTALL="$HOME/.deno"');
        expect(rc).toContain('export PATH="$DENO_INSTALL/bin:$PATH"');

        // Deno runs TypeScript directly
        const script = path.join(os.tmpdir(), 'codify-deno-test.ts');
        await fs.writeFile(script, 'const n: number = 40 + 2;\nconsole.log(`answer ${n}`);\n');
        expect(await testSpawn(`deno run ${script}`)).toMatchObject({ status: SpawnStatus.SUCCESS, data: expect.stringContaining('answer 42') });
        await fs.rm(script, { force: true });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'deno',
          version: 'latest',
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const { status, data } = await testSpawn('deno --version');
          expect(status).toBe(SpawnStatus.SUCCESS);
          expect(data).not.toContain('deno 2.4.5');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('deno --version')).toMatchObject({ status: SpawnStatus.ERROR });
        await expect(fs.access(denoDir)).rejects.toThrow();

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('DENO_INSTALL');
      },
    });
  });
});
