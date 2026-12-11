import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/schemas';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

// The deploy test needs a real Vercel account. Export a token (vercel.com/account/tokens) as VERCEL_TOKEN before
// running it, otherwise it is skipped. The CLI reads it, so no browser login is needed.
const token = process.env.VERCEL_TOKEN;

describe('Vercel integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can install and uninstall the Vercel CLI', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
      { type: 'vercel' },
    ], {
      validateApply: async () => {
        const result = await testSpawn('vercel --version');
        expect(result.status).toBe(SpawnStatus.SUCCESS);
      },
      validateDestroy: async () => {
        const result = await testSpawn('which vercel');
        expect(result.status).toBe(SpawnStatus.ERROR);
      },
    });
  });

  it.skipIf(!token)('Can deploy a static site and delete it', { timeout: 600_000 }, async () => {
    const projectName = `codify-test-${Date.now()}`;
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-vercel-'));
    await fs.writeFile(path.join(directory, 'index.html'), '<h1>Deployed by Codify</h1>');

    try {
      await PluginTester.fullTest(pluginPath, [
        { type: 'nvm', nodeVersions: ['lts'], global: 'lts' },
        { type: 'vercel' },
        { type: 'vercel-project', projectName, directory },
      ], {
        validateApply: async () => {
          const result = await testSpawn(`vercel project inspect ${projectName}`);
          expect(result.status).toBe(SpawnStatus.SUCCESS);
        },
        validateDestroy: async () => {
          const result = await testSpawn(`vercel project inspect ${projectName}`);
          expect(result.status).toBe(SpawnStatus.ERROR);
        },
      });
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});
