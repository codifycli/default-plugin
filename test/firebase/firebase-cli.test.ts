import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

// firebase-auth and firebase-app need a person to log in with a Google account, so they aren't tested here
describe('firebase-cli integration tests', { skip: os.platform() === 'linux' && os.arch() !== 'x64' }, () => {
  it('Installs and uninstalls the Firebase CLI', { timeout: 600000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'firebase-cli' }], {
      validateApply: async () => {
        expect((await testSpawn('firebase --version')).status).toBe(SpawnStatus.SUCCESS);
      },
      validateDestroy: async () => {
        expect((await testSpawn('command -v firebase')).status).toBe(SpawnStatus.ERROR);
      },
    });
  });
});
