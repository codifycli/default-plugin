import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';

describe('UTM tests', { skip: !Utils.isMacOS() }, async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can install and uninstall UTM', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'utm' }], {
      validateApply: async () => {
        expect(await testSpawn('test -d /Applications/UTM.app')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('utmctl version')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      validateDestroy: async () => {
        expect(await testSpawn('test -d /Applications/UTM.app')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
