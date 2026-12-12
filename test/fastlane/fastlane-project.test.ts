import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/plugin-core';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');
const projectDir = path.join(os.homedir(), 'fastlane-project-tests', 'notes');

describe('fastlane-project integration tests', () => {
  afterAll(() => {
    fs.rmSync(path.dirname(projectDir), { recursive: true, force: true });
  });

  it('Adds the lanes, keeps the user\'s own and removes only its part', { timeout: 900000 }, async () => {
    fs.mkdirSync(path.join(projectDir, 'fastlane'), { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'fastlane', 'Fastfile'), 'lane :hello do\n  puts "hello"\nend\n');

    const android = { packageName: 'com.yourname.notes', firebaseProjectId: 'yourname-notes', testers: ['a@example.com'] };
    await PluginTester.fullTest(pluginPath, [
      { type: 'rbenv', rubyVersions: ['latest'], global: 'latest' },
      { type: 'fastlane-project', directory: projectDir, android, dependsOn: ['rbenv'] },
    ], {
      skipImport: true,
      validateApply: async () => {
        const fastfile = fs.readFileSync(path.join(projectDir, 'fastlane', 'Fastfile'), 'utf8');
        expect(fastfile).toContain('lane :hello do');
        expect(fastfile).toContain('lane :firebase do');
        expect(fs.readFileSync(path.join(projectDir, 'fastlane', 'Pluginfile'), 'utf8')).toContain('fastlane-plugin-firebase_app_distribution');
        expect(fs.existsSync(path.join(projectDir, 'Gemfile.lock'))).toBe(true);

        const lanes = await testSpawn(`cd ${projectDir} && bundle exec fastlane lanes --json`);
        expect(lanes.status).toBe(SpawnStatus.SUCCESS);
      },
      testModify: {
        modifiedConfigs: [
          { type: 'fastlane-project', directory: projectDir, android: { ...android, testers: ['a@example.com', 'b@example.com'] } },
        ],
        validateModify: async () => {
          expect(fs.readFileSync(path.join(projectDir, 'fastlane', 'Fastfile'), 'utf8')).toContain("testers: 'a@example.com,b@example.com'");
        },
      },
      validateDestroy: async () => {
        const fastfile = fs.readFileSync(path.join(projectDir, 'fastlane', 'Fastfile'), 'utf8');
        expect(fastfile).toContain('lane :hello do');
        expect(fastfile).not.toContain('codify fastlane-project');
        expect(fs.existsSync(path.join(projectDir, 'Gemfile'))).toBe(false);
      },
    });
  });
});
