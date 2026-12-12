import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');
const projectsDir = path.join(os.homedir(), 'ios-app-tests');

describe('ios-app integration tests', { skip: !Utils.isMacOS() }, () => {
  afterAll(() => {
    fs.rmSync(projectsDir, { recursive: true, force: true });
  });

  for (const template of ['notes', 'empty'] as const) {
    it(`Creates the ${template} app and builds it for the simulator`, { timeout: 1800000 }, async () => {
      const dir = path.join(projectsDir, template);
      await PluginTester.fullTest(pluginPath, [
        { type: 'ios-app', directory: dir, appName: 'My Notes', bundleId: `com.codify.test.${template}`, template },
      ], {
        skipUninstall: true,
        skipImport: true,
        validateApply: async () => {
          expect(fs.existsSync(path.join(dir, 'MyNotes.xcodeproj'))).toBe(true);
          expect(fs.existsSync(path.join(dir, 'MyNotes', 'Assets.xcassets', 'AppIcon.appiconset', 'AppIcon.png'))).toBe(true);

          // Compiles without signing: proves the generated Swift and project are valid
          const build = await testSpawn(`cd ${dir} && xcodebuild -scheme MyNotes -destination 'generic/platform=iOS Simulator' -quiet CODE_SIGNING_ALLOWED=NO build`);
          expect(build.status).toBe(SpawnStatus.SUCCESS);
        },
      });

      // The app is the user's: destroy leaves it.
      expect(fs.existsSync(path.join(dir, 'project.yml'))).toBe(true);
    });
  }
});
