import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import fs from 'node:fs';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

describe('vcpkg tests', async () => {
  it('Can install vcpkg with libraries', { timeout: 1_800_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'gcc' },
      { type: 'cmake', ninja: true },
      { type: 'vcpkg', packages: ['fmt'] },
    ], {
      skipUninstall: true,
      validateApply: async () => {
        expect(await testSpawn('vcpkg version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect((await testSpawn('echo $VCPKG_ROOT')).data.trim()).toBe(path.join(os.homedir(), 'vcpkg'));
        expect((await testSpawn('vcpkg list')).data).toContain('fmt:');
      },
      testModify: {
        // Only the resource that changes: the modify phase rejects noop plans.
        modifiedConfigs: [
          { type: 'vcpkg', packages: ['fmt', 'nlohmann-json'] },
        ],
        validateModify: async () => {
          const { data } = await testSpawn('vcpkg list');
          expect(data).toContain('fmt:');
          expect(data).toContain('nlohmann-json:');
        },
      },
    });

    await PluginTester.uninstall(pluginPath, [{ type: 'vcpkg', packages: ['fmt', 'nlohmann-json'] }]);
    expect(fs.existsSync(path.join(os.homedir(), 'vcpkg'))).toBe(false);
    // The GitHub runner images ship their own vcpkg, so check that Codify's is gone from the shell instead
    expect((await testSpawn('command -v vcpkg || true')).data).not.toContain(path.join(os.homedir(), 'vcpkg'));
    expect((await testSpawn('echo $VCPKG_ROOT')).data.trim()).not.toBe(path.join(os.homedir(), 'vcpkg'));
  });
});
