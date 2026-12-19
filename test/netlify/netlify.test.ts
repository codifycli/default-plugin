import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/schemas';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

// The deploy test needs a real Netlify account. Export a personal access token as NETLIFY_AUTH_TOKEN before running
// it, otherwise it is skipped. The CLI reads it, so no browser login is needed.
const token = process.env.NETLIFY_AUTH_TOKEN;

describe('Netlify integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can install and uninstall the Netlify CLI', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
      { type: 'netlify' },
    ], {
      validateApply: async () => {
        const result = await testSpawn('netlify --version');
        expect(result.status).toBe(SpawnStatus.SUCCESS);
      },
      validateDestroy: async () => {
        const result = await testSpawn('which netlify');
        expect(result.status).toBe(SpawnStatus.ERROR);
      },
    });
  });

  it.skipIf(!token)('Can deploy a static site and delete it', { timeout: 600_000 }, async () => {
    const siteName = `codify-test-${Date.now()}`;
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-netlify-'));
    await fs.mkdir(path.join(directory, 'public'));
    await fs.writeFile(path.join(directory, 'public', 'index.html'), '<h1>Deployed by Codify</h1>');
    const getSite = `netlify api getSite --data '{"site_id":"${siteName}.netlify.app"}'`;

    try {
      await PluginTester.fullTest(pluginPath, [
        { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
        { type: 'netlify' },
        { type: 'netlify-site', siteName, directory, publishDirectory: 'public' },
      ], {
        validateApply: async () => {
          const result = await testSpawn(getSite);
          expect(result.status).toBe(SpawnStatus.SUCCESS);
        },
        validateDestroy: async () => {
          const result = await testSpawn(getSite);
          expect(result.status).toBe(SpawnStatus.ERROR);
        },
      });
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});
