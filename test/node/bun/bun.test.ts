import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../../test-utils.js';

describe('bun resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const bunDir = path.join(os.homedir(), '.bun');

  it('Installs a pinned Bun with a global package, upgrades it to latest, then removes it', { timeout: 600000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'bun',
      version: '1.2.21',
      globalPackages: ['cowsay'],
    }], {
      validateApply: async () => {
        expect(await testSpawn('bun --version')).toMatchObject({ status: SpawnStatus.SUCCESS, data: expect.stringContaining('1.2.21') });
        expect(await testSpawn('bunx --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('which bun')).toMatchObject({ data: expect.stringContaining('.bun/bin/bun') });

        // The global package's command is on PATH
        expect(await testSpawn('cowsay codify')).toMatchObject({ status: SpawnStatus.SUCCESS, data: expect.stringContaining('codify') });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain('export BUN_INSTALL="$HOME/.bun"');
        expect(rc).toContain('export PATH="$BUN_INSTALL/bin:$PATH"');

        // Bun runs TypeScript directly
        const script = path.join(os.tmpdir(), 'codify-bun-test.ts');
        await fs.writeFile(script, 'const n: number = 40 + 2;\nconsole.log(`answer ${n}`);\n');
        expect(await testSpawn(`bun run ${script}`)).toMatchObject({ status: SpawnStatus.SUCCESS, data: expect.stringContaining('answer 42') });
        await fs.rm(script, { force: true });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'bun',
          version: 'latest',
          globalPackages: ['cowsay', 'typescript'],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const { status, data } = await testSpawn('bun --version');
          expect(status).toBe(SpawnStatus.SUCCESS);
          expect(data.trim()).not.toBe('1.2.21');
          expect(await testSpawn('tsc --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('bun --version')).toMatchObject({ status: SpawnStatus.ERROR });
        await expect(fs.access(bunDir)).rejects.toThrow();

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('BUN_INSTALL');
      },
    });
  });
});
