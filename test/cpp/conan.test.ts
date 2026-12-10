import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import fs from 'node:fs';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

describe('conan tests', async () => {
  it('Can install conan with a profile and remotes', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'gcc' },
      { type: 'conan', remotes: [{ name: 'codify-test', url: 'https://conan.example.com/one' }] },
    ], {
      skipUninstall: true,
      validateApply: async () => {
        expect(await testSpawn('conan --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(fs.existsSync(path.join(os.homedir(), '.conan2', 'profiles', 'default'))).toBe(true);
        expect((await testSpawn('conan remote list')).data).toContain('https://conan.example.com/one');
      },
      testModify: {
        // Only the resource that changes: the modify phase rejects noop plans.
        modifiedConfigs: [
          { type: 'conan', remotes: [{ name: 'codify-test', url: 'https://conan.example.com/two' }] },
        ],
        validateModify: async () => {
          const { data } = await testSpawn('conan remote list');
          expect(data).toContain('https://conan.example.com/two');
          expect(data).not.toContain('https://conan.example.com/one');
          // ConanCenter wasn't listed and stays.
          expect(data).toContain('conancenter');
        },
      },
    });

    await PluginTester.uninstall(pluginPath, [{ type: 'conan' }]);
    expect(await testSpawn('conan --version')).toMatchObject({ status: SpawnStatus.ERROR });
  });
});
