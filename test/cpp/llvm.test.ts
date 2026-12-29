import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

// The GitHub Linux runners ship clang, clang-format and clang-tidy outside of the clang packages, which Codify doesn't
// manage. On Linux also check the package database, so those copies don't hide what Codify installed and removed.
// (Arch's clang package has clang-format and clang-tidy.)
const clangFormatPackage = Utils.isLinux()
  ? (Utils.isArchBased()
    ? 'pacman -Q clang'
    : "dpkg-query -W -f='${db:Status-Abbrev}' clang-format 2>/dev/null | grep -q '^ii' || rpm -q clang-tools-extra")
  : undefined;

describe('llvm tests', async () => {
  it('Can install Clang with clang-format and clang-tidy', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'llvm' }], {
      validateApply: async () => {
        expect(await testSpawn('clang++ --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('clang-format --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('clang-tidy --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        if (clangFormatPackage) {
          expect(await testSpawn(clangFormatPackage)).toMatchObject({ status: SpawnStatus.SUCCESS });
        }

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
        expect(await testSpawn(clangFormatPackage ?? 'clang-format --version')).toMatchObject({ status: SpawnStatus.ERROR });
        const shellRc = await fs.readFile(Utils.getPrimaryShellRc(), 'utf8').catch(() => '');
        expect(shellRc).not.toContain('opt/llvm/bin');
      },
    });
  });
});
