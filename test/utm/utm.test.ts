import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';

// Skipped on CI: nobody can answer macOS's "wants to control UTM" Automation prompt on a GitHub runner, so utmctl and
// every AppleScript command to UTM time out there.
describe('UTM tests', { skip: !Utils.isMacOS() || Boolean(process.env.CI) }, async () => {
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
