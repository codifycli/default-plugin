import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');
const dir = path.join(os.homedir(), 'android-app-tests', 'notes');

// The Android CLI runs on Macs and x86_64 Linux only
describe('android-app integration tests', { skip: Utils.isLinux() && os.arch() !== 'x64' }, () => {
  afterAll(() => {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true });
  });

  it('Creates an empty Compose app that builds a debug APK', { timeout: 1800000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'jenv', add: ['21'], global: '21' },
      { type: 'android-cli', sdkPackages: ['platform-tools'] },
      { type: 'android-app', directory: dir, appName: 'Notes', applicationId: 'com.codify.test.notes', dependsOn: ['jenv', 'android-cli'] },
    ], {
      skipUninstall: true,
      skipImport: true,
      validateApply: async () => {
        expect(fs.readFileSync(path.join(dir, 'app', 'build.gradle.kts'), 'utf8')).toContain('applicationId = "com.codify.test.notes"');
        const build = await testSpawn(`cd ${dir} && ./gradlew --no-daemon -q :app:assembleDebug`);
        expect(build.status).toBe(SpawnStatus.SUCCESS);
        expect(fs.existsSync(path.join(dir, 'app', 'build', 'outputs', 'apk', 'debug', 'app-debug.apk'))).toBe(true);
      },
    });
  });
});
