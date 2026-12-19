import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');
const dir = path.join(os.homedir(), 'flutter-app-tests', 'my_notes');

describe('flutter-app integration tests', () => {
  afterAll(() => {
    fs.rmSync(path.dirname(dir), { recursive: true, force: true });
  });

  it('Creates an empty Flutter app with the right IDs', { timeout: 1800000 }, async () => {
    const flutter = Utils.isMacOS()
      ? { type: 'homebrew', casks: ['flutter'] }
      : { type: 'snap', install: [{ name: 'flutter', classic: true }] };

    await PluginTester.fullTest(pluginPath, [
      flutter,
      { type: 'flutter-app', directory: dir, org: 'com.codify.test', empty: true, platforms: ['ios', 'android'], dependsOn: [flutter.type] },
    ], {
      skipUninstall: true,
      skipImport: true,
      validateApply: async () => {
        expect(fs.readFileSync(path.join(dir, 'pubspec.yaml'), 'utf8')).toContain('name: my_notes');
        const gradle = fs.readFileSync(path.join(dir, 'android', 'app', 'build.gradle.kts'), 'utf8');
        expect(gradle).toContain('applicationId = "com.codify.test.my_notes"');
        expect(fs.readFileSync(path.join(dir, 'ios', 'Runner.xcodeproj', 'project.pbxproj'), 'utf8')).toContain('com.codify.test.myNotes');
        expect((await testSpawn(`cd ${dir} && flutter analyze`)).status).toBe(SpawnStatus.SUCCESS);
      },
    });
  });
});
