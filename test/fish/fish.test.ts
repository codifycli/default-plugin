import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

const abbreviationsFile = path.join(os.homedir(), '.config', 'fish', 'conf.d', 'codify-abbreviations.fish');

async function loginShell(): Promise<string> {
  const command = TestUtils.isMacOS()
    ? `dscl . -read /Users/${os.userInfo().username} UserShell`
    : `getent passwd ${os.userInfo().username}`;
  const { data } = await testSpawn(command);
  return data.trim();
}

describe('fish resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs fish, makes it the login shell and installs plugins and abbreviations', { timeout: 600000 }, async () => {
    const originalShell = await loginShell();
    expect(originalShell).not.toMatch(/\/fish\s*$/);

    await PluginTester.fullTest(pluginPath, [{
      type: 'fish',
      defaultShell: true,
      plugins: ['jorgebucaran/autopair.fish'],
      abbreviations: { gs: 'git status' },
    }], {
      validateApply: async () => {
        expect(await testSpawn('fish --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const { data: fishPath } = await testSpawn('command -v fish');
        const fish = fishPath.trim().split('\n').at(-1)!.trim();
        expect(await loginShell()).toContain(fish);
        expect(await fs.readFile('/etc/shells', 'utf8')).toContain(fish);

        const { status, data: plugins } = await testSpawn('fish -c "fisher list"');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(plugins.toLowerCase()).toContain('jorgebucaran/autopair.fish');

        expect(await fs.readFile(abbreviationsFile, 'utf8')).toContain("abbr --add --global gs 'git status'");
        expect(await testSpawn('fish -c "abbr --query gs"')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'fish',
          defaultShell: false,
          plugins: ['jorgebucaran/autopair.fish', 'jorgebucaran/replay.fish'],
          abbreviations: { gs: 'git status --short', gco: 'git checkout' },
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          expect(await loginShell()).not.toMatch(/\/fish\s*$/);

          const { data: plugins } = await testSpawn('fish -c "fisher list"');
          expect(plugins.toLowerCase()).toContain('jorgebucaran/replay.fish');
          expect(plugins.toLowerCase()).toContain('jorgebucaran/autopair.fish');

          const abbreviations = await fs.readFile(abbreviationsFile, 'utf8');
          expect(abbreviations).toContain("abbr --add --global gs 'git status --short'");
          expect(abbreviations).toContain("abbr --add --global gco 'git checkout'");
          expect(await testSpawn('fish -c "abbr --query gco"')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('fish --version')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await loginShell()).not.toMatch(/\/fish\s*$/);
        expect(await fs.readFile('/etc/shells', 'utf8')).not.toMatch(/\/fish$/m);
        expect(await fs.readFile(abbreviationsFile, 'utf8').catch(() => '')).not.toContain('gco');
      },
    });
  });
});
