import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { SpawnStatus } from '@codifycli/schemas';
import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

// Needs gh signed in to a throwaway GitHub account (GH_TOKEN with the repo scope works). The test publishes from a
// new public repository named codify-pages-test-<time> and turns Pages off again; delete the repository afterwards.
const enabled = Boolean(process.env.GITHUB_PAGES_TEST);

describe('GitHub Pages integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it.skipIf(!enabled)('Can publish a static site and turn Pages off', { timeout: 600_000 }, async () => {
    const repository = `codify-pages-test-${Date.now()}`;
    const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-pages-'));
    await fs.mkdir(path.join(directory, 'dist', '_assets'), { recursive: true });
    await fs.writeFile(path.join(directory, 'dist', 'index.html'), '<h1>Published by Codify</h1>');
    await fs.writeFile(path.join(directory, 'dist', '_assets', 'site.css'), 'h1 { color: green; }');

    try {
      await PluginTester.fullTest(pluginPath, [
        { type: 'github-cli' },
        { type: 'github-pages', directory, repository, buildCommand: '' },
      ], {
        validateApply: async () => {
          const result = await testSpawn(`gh api "repos/$(gh api user --jq .login)/${repository}/pages" --jq .source.branch`);
          expect(result.status).toBe(SpawnStatus.SUCCESS);
          expect(result.data.trim()).toBe('gh-pages');
        },
        validateDestroy: async () => {
          const result = await testSpawn(`gh api "repos/$(gh api user --jq .login)/${repository}/pages"`);
          expect(result.status).toBe(SpawnStatus.ERROR);
        },
      });
    } finally {
      await fs.rm(directory, { recursive: true, force: true });
    }
  });
});
