import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('nix resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const profileBin = path.join(os.homedir(), '.nix-profile', 'bin');

  const exists = async (file: string) => fs.access(file).then(() => true, () => false);

  it('Installs Nix, adds packages and uninstalls it', { timeout: 1_800_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'nix',
      packages: ['hello'],
    }], {
      validateApply: async () => {
        expect(await exists('/nix/var/nix/profiles/default/bin/nix')).toBe(true);
        expect(await testSpawn('nix --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await exists(path.join(profileBin, 'hello'))).toBe(true);

        const { data } = await testSpawn(`${path.join(profileBin, 'hello')}`);
        expect(data).toContain('Hello, world!');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'nix',
          packages: ['hello', 'nixpkgs#jq'],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          expect(await exists(path.join(profileBin, 'jq'))).toBe(true);
          expect(await exists(path.join(profileBin, 'hello'))).toBe(true);
        },
      },
      validateDestroy: async () => {
        expect(await exists('/nix/var/nix/profiles/default/bin/nix')).toBe(false);
        expect(await testSpawn('nix --version')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
