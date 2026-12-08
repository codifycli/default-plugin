import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('Shell tweaks resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const shellRc = TestUtils.getPrimaryShellRc();

  it('Can turn shell tweaks on, change them and remove them', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      {
        type: 'shell-tweaks',
        showPath: true,
        showGitBranch: true,
        betterHistory: true,
      }
    ], {
      validateApply: async () => {
        const contents = await fs.readFile(shellRc, 'utf8');
        expect(contents).toContain('# >>> codify shell-tweaks >>>');
        expect(contents).toContain('# codify:showGitBranch');

        const { data } = await testSpawn('echo "HISTSIZE=$HISTSIZE"');
        expect(data).toContain('HISTSIZE=100000');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'shell-tweaks',
          showPath: true,
          showGitBranch: false,
          betterHistory: true,
          historySearch: true,
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const contents = await fs.readFile(shellRc, 'utf8');
          expect(contents).not.toContain('# codify:showGitBranch');
          expect(contents).toContain('# codify:historySearch');
          expect(contents.match(/# >>> codify shell-tweaks >>>/g)).toHaveLength(1);
        },
      },
      validateDestroy: async () => {
        const contents = await fs.readFile(shellRc, 'utf8');
        expect(contents).not.toContain('codify shell-tweaks');
      },
    });
  });
});
