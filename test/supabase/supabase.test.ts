import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('supabase resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs the Supabase CLI and removes it again', { timeout: 600_000 }, async () => {
    const project = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-supabase-'));

    await PluginTester.fullTest(pluginPath, [{ type: 'supabase' }], {
      validateApply: async () => {
        const version = await testSpawn('supabase --version');
        expect(version.status).toBe(SpawnStatus.SUCCESS);
        expect(version.data).toMatch(/\d+\.\d+\.\d+/);

        // supabase init only writes files, so it works without Docker running
        expect(await testSpawn(`cd ${project} && supabase init --force`)).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await fs.readFile(path.join(project, 'supabase', 'config.toml'), 'utf8')).toContain('project_id');
      },
      validateDestroy: async () => {
        expect(await testSpawn('command -v supabase')).toMatchObject({ status: SpawnStatus.ERROR });
        // The project the CLI made is the user's and stays
        expect(await fs.stat(path.join(project, 'supabase', 'config.toml'))).toBeTruthy();
      },
    });

    await fs.rm(project, { recursive: true, force: true });
  });
});
