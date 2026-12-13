import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('starship resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const tomlPath = path.join(os.homedir(), '.config', 'starship.toml');

  afterAll(async () => {
    await fs.rm(tomlPath, { force: true });
    await fs.rm(`${tomlPath}.bak`, { force: true });
  });

  it('Installs Starship, hooks it into the shell and writes a preset with settings', { timeout: 300000 }, async () => {
    // A hand written config is kept as starship.toml.bak before the preset replaces it
    await fs.mkdir(path.dirname(tomlPath), { recursive: true });
    await fs.writeFile(tomlPath, '# mine\nadd_newline = true\n');

    await PluginTester.fullTest(pluginPath, [{
      type: 'starship',
      preset: 'plain-text-symbols',
      settings: { add_newline: false, aws: { disabled: true } },
    }], {
      validateApply: async () => {
        expect(await testSpawn('starship --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain(`eval "$(starship init ${TestUtils.getShell()})"`);

        const toml = await fs.readFile(tomlPath, 'utf8');
        expect(toml.split('\n')[0]).toBe('# Starship preset: plain-text-symbols (written by Codify)');
        expect(toml).toMatch(/add_newline = false/);
        expect(toml).toMatch(/\[aws\][^[]*disabled = true/);
        expect(await fs.readFile(`${tomlPath}.bak`, 'utf8')).toContain('# mine');

        // Starship reads the file without complaining and prints a prompt
        const { status, data } = await testSpawn('starship prompt');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data).not.toMatch(/Unable to parse/i);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'starship',
          preset: 'bracketed-segments',
          settings: { add_newline: false, aws: { disabled: true }, directory: { truncation_length: 2 } },
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const toml = await fs.readFile(tomlPath, 'utf8');
          expect(toml.split('\n')[0]).toBe('# Starship preset: bracketed-segments (written by Codify)');
          expect(toml).toMatch(/add_newline = false/);
          expect(toml).toMatch(/truncation_length = 2/);
          expect(await testSpawn('starship prompt')).toMatchObject({ status: SpawnStatus.SUCCESS });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('starship --version')).toMatchObject({ status: SpawnStatus.ERROR });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('starship init');

        // The settings stay for a reinstall
        expect(await fs.readFile(tomlPath, 'utf8')).toContain('bracketed-segments');
      },
    });
  });
});
