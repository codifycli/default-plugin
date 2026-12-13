import { Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('curl integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  // Linux only: macOS always has /usr/bin/curl. On a machine without curl this installs it; with it, it's a no-op.
  it.skipIf(!Utils.isLinux())('Installs curl', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'curl' }], {
      // Destroying curl does nothing: the system depends on it
      skipUninstall: true,
      // Import is turned off for this resource (it isn't something to capture into a config)
      skipImport: true,
      validateApply: async () => {
        expect((await testSpawn('curl --version')).data).toContain('curl');
      },
    });
  });
});
