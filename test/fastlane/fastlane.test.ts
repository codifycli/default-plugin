import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');

describe('fastlane integration tests', () => {
  it('Installs and uninstalls fastlane', { timeout: 900000 }, async () => {
    // On Linux fastlane is a gem: it needs Ruby 3.3 or newer from rbenv
    const ruby = Utils.isLinux() ? [{ type: 'rbenv', rubyVersions: ['latest'], global: 'latest' }] : [];
    await PluginTester.fullTest(pluginPath, [
      ...ruby,
      { type: 'fastlane', ...(Utils.isLinux() ? { dependsOn: ['rbenv'] } : {}) },
    ], {
      validateApply: async () => {
        expect((await testSpawn('fastlane --version')).status).toBe(SpawnStatus.SUCCESS);
      },
      validateDestroy: async () => {
        expect((await testSpawn('command -v fastlane')).status).toBe(SpawnStatus.ERROR);
      },
    });
  });
});
