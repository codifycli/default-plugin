import { Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('unzip integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  // Linux only. On a machine without unzip this installs it; with it, it's a no-op.
  it.skipIf(!Utils.isLinux())('Installs unzip', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'unzip' }], {
      // Destroying unzip does nothing: other software may use it
      skipUninstall: true,
      // Import is turned off for this resource (it isn't something to capture into a config)
      skipImport: true,
      validateApply: async () => {
        expect((await testSpawn('unzip -v')).data).toContain('UnZip');
      },
    });
  });
});
