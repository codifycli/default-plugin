import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

const pluginPath = path.resolve('./src/index.ts');
const projectDir = path.join(os.homedir(), 'mise-install-tests', 'web-app');

describe('mise-install integration tests', () => {
  it('Installs the tools a project pins, only when they are missing', { timeout: 600_000 }, async () => {
    fs.mkdirSync(projectDir, { recursive: true });
    fs.writeFileSync(path.join(projectDir, 'mise.toml'), '[tools]\njq = "1.7.1"\n');

    const configs = [
      { type: 'mise' },
      { type: 'mise-install', directory: projectDir },
    ];

    await PluginTester.fullTest(pluginPath, configs, {
      skipUninstall: true,
      skipImport: true,
      validateApply: async () => {
        expect(await testSpawn(`cd ${projectDir} && jq --version`)).toMatchObject({
          status: SpawnStatus.SUCCESS,
          data: expect.stringContaining('jq-1.7.1'),
        });
        expect(await testSpawn(`cd ${projectDir} && mise trust --show`)).toMatchObject({
          data: expect.stringContaining(': trusted'),
        });
      },
    });

    // Everything installed: no changes
    await PluginTester.fullTest(pluginPath, configs, {
      skipUninstall: true,
      skipImport: true,
      validatePlan: (plans) => {
        expect(plans.find((p) => p.resourceType === 'mise-install')).toMatchObject({ operation: ResourceOperation.NOOP });
      },
    });

    // The project bumps a version: the next apply installs it
    fs.writeFileSync(path.join(projectDir, 'mise.toml'), '[tools]\njq = "1.8.0"\n');
    await PluginTester.fullTest(pluginPath, configs, {
      skipUninstall: true,
      skipImport: true,
      validatePlan: (plans) => {
        expect(plans.find((p) => p.resourceType === 'mise-install')).toMatchObject({ operation: ResourceOperation.CREATE });
      },
      validateApply: async () => {
        expect(await testSpawn(`cd ${projectDir} && jq --version`)).toMatchObject({
          status: SpawnStatus.SUCCESS,
          data: expect.stringContaining('jq-1.8.0'),
        });
      },
    });
  });

  afterAll(async () => {
    const { status } = await testSpawn('mise --version');
    if (status === SpawnStatus.SUCCESS) {
      await PluginTester.uninstall(pluginPath, [{ type: 'mise' }]);
    }

    fs.rmSync(path.join(os.homedir(), 'mise-install-tests'), { force: true, recursive: true });
    await testSpawn('rm -rf ~/.config/mise');
  }, 120_000);
});
