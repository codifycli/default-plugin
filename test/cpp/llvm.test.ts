import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

describe('llvm tests', async () => {
  it('Can install Clang with clang-format and clang-tidy', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'llvm' }], {
      validateApply: async () => {
        expect(await testSpawn('clang++ --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('clang-format --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('clang-tidy --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        if (Utils.isMacOS()) {
          // Appended to PATH: clang stays Apple's.
          expect((await testSpawn('clang --version')).data).toContain('Apple');
        }
      },
      testModify: Utils.isMacOS() ? {
        modifiedConfigs: [{ type: 'llvm', overrideAppleClang: true }],
        validateModify: async () => {
          expect((await testSpawn('clang --version')).data).not.toContain('Apple');
        },
      } : undefined,
      validateDestroy: async () => {
        expect(await testSpawn('clang-format --version')).toMatchObject({ status: SpawnStatus.ERROR });
        const shellRc = await fs.readFile(Utils.getPrimaryShellRc(), 'utf8').catch(() => '');
        expect(shellRc).not.toContain('opt/llvm/bin');
      },
    });
  });
});
