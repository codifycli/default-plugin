import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import os from 'node:os';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

// Outside any project, so no package.json decides the version
const yarnVersion = `cd ${os.tmpdir()} && COREPACK_ENABLE_DOWNLOAD_PROMPT=0 yarn --version`;

describe('Yarn tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  beforeAll(async () => {
    // GitHub's runner images come with a Yarn 1 installed with npm. Remove it so the test starts without yarn
    const { data } = await testSpawn('which -a yarn yarnpkg 2>/dev/null || true');
    const preinstalled = data.split('\n').map((line) => line.trim()).filter((line) => line.startsWith('/'));
    for (const file of preinstalled) {
      await testSpawn(`rm -f '${file}'`, { requiresRoot: true });
    }

    await PluginTester.install(pluginPath, [
      {
        type: 'nvm',
        global: '24',
        nodeVersions: ['24'],
      },
    ]);
  }, 500000);

  it('Installs Yarn with Corepack and switches between Yarn 4 and Yarn Classic', { timeout: 500000 }, async () => {
    expect(await testSpawn('command -v yarn')).toMatchObject({ status: SpawnStatus.ERROR });

    await PluginTester.fullTest(pluginPath, [
      { type: 'yarn', version: '4.9.1' },
    ], {
      validateApply: async () => {
        const { status, data } = await testSpawn(yarnVersion);
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data.trim().split('\n').at(-1)).toBe('4.9.1');

        const { data: yarnPath } = await testSpawn('readlink -f "$(command -v yarn)" || realpath "$(command -v yarn)"');
        expect(yarnPath).toContain('corepack');
      },
      testModify: {
        modifiedConfigs: [{ type: 'yarn', version: '1.22.22' }],
        validateModify: async () => {
          const { data } = await testSpawn(yarnVersion);
          expect(data.trim().split('\n').at(-1)).toBe('1.22.22');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('command -v yarn')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  // Don't uninstall Node.js here. The test harness needs it
});
