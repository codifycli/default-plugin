import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import path from 'node:path';

import { newestVersion, parseNodeReleaseList } from '../../../src/utils/version-aliases.js';
import { expectConverged } from '../../version-alias-utils.js';

describe('nvm latest / lts keywords', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const config = { type: 'nvm', nodeVersions: ['lts', 'latest'], global: 'lts' };

  it('Installs the latest and LTS releases and converges', { timeout: 500000 }, async () => {
    await PluginTester.fullTest(pluginPath, [config], {
      validateApply: async () => {
        const remote = parseNodeReleaseList((await testSpawn('nvm ls-remote --no-colors')).data);
        const latest = `v${newestVersion(remote.map((r) => r.version))}`;
        const lts = `v${newestVersion(remote.filter((r) => r.isLts).map((r) => r.version))}`;

        const installed = (await testSpawn('nvm ls --no-colors')).data;
        expect(installed).toContain(lts);
        expect(installed).toContain(latest);
        expect((await testSpawn('node --version')).data.trim()).toBe(lts);

        await expectConverged(pluginPath, config);
      },
      validateImport: (results) => {
        // Import with the user's config maps the installed releases back to the keywords
        expect(results[0]?.parameters.nodeVersions).toEqual(expect.arrayContaining(['lts', 'latest']));
      },
    });
  });
});

describe('nvm current and ranges', () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Keeps an existing default with current and only switches it when a range rules it out', { timeout: 500000 }, async () => {
    // An older Node is installed and the default, like on a machine that already had nvm
    await PluginTester.install(pluginPath, [{ type: 'nvm', nodeVersions: ['20'], global: '20' }]);

    const keep = { type: 'nvm', nodeVersions: ['current'], global: 'current' };
    await PluginTester.fullTest(pluginPath, [keep], {
      skipUninstall: true,
      validateApply: async () => {
        expect((await testSpawn('node --version')).data.trim()).toMatch(/^v20\./);
        await expectConverged(pluginPath, keep);
      },
      validateImport: (results) => {
        expect(results[0]?.parameters.nodeVersions).toContain('current');
        expect(results[0]?.parameters.global).toBe('current');
      },
    });

    // A tool needs Node 22.12 or newer: the range installs a release inside it and current moves the default there
    const needsNewer = { type: 'nvm', nodeVersions: ['current', '>=22.12'], global: 'current' };
    await PluginTester.fullTest(pluginPath, [needsNewer], {
      validateApply: async () => {
        const version = (await testSpawn('node --version')).data.trim();
        const [major, minor] = version.slice(1).split('.').map(Number);
        expect(major > 22 || (major === 22 && minor >= 12)).toBe(true);
        expect((await testSpawn('nvm ls --no-colors')).data).toMatch(/v20\./);
        await expectConverged(pluginPath, needsNewer);
      },
    });
  });
});
