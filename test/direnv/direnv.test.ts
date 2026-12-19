import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('direnv resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const projects = path.join(os.homedir(), 'codify-direnv-projects');
  const project = path.join(projects, 'app');
  const tomlPath = path.join(os.homedir(), '.config', 'direnv', 'direnv.toml');

  afterAll(async () => {
    await fs.rm(projects, { recursive: true, force: true });
    await fs.rm(tomlPath, { force: true });
  });

  it('Installs direnv, hooks it into the shell and loads trusted projects without direnv allow', { timeout: 300000 }, async () => {
    await fs.mkdir(project, { recursive: true });
    await fs.writeFile(path.join(project, '.envrc'), 'export CODIFY_DIRENV_TEST=from-envrc\n');
    await fs.writeFile(path.join(project, '.env'), 'CODIFY_DOTENV_TEST=from-dotenv\n');

    await PluginTester.fullTest(pluginPath, [{
      type: 'direnv',
      trustedDirectories: ['~/codify-direnv-projects'],
    }], {
      validateApply: async () => {
        expect(await testSpawn('direnv version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain(`eval "$(direnv hook ${TestUtils.getShell()})"`);

        // A trusted folder loads without direnv allow
        const { data } = await testSpawn(`direnv exec ${project} printenv CODIFY_DIRENV_TEST`);
        expect(data).toContain('from-envrc');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'direnv',
          loadDotenv: true,
          trustedDirectories: ['~/codify-direnv-projects'],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const toml = await fs.readFile(tomlPath, 'utf8');
          expect(toml).toMatch(/load_dotenv = true/);
          expect(toml).toContain(projects);

          // direnv prefers .envrc when a folder has both, so check .env in a folder with only a .env
          const dotenvOnly = path.join(projects, 'dotenv-only');
          await fs.mkdir(dotenvOnly, { recursive: true });
          await fs.writeFile(path.join(dotenvOnly, '.env'), 'CODIFY_DOTENV_TEST=from-dotenv\n');
          const { data } = await testSpawn(`direnv exec ${dotenvOnly} printenv CODIFY_DOTENV_TEST`);
          expect(data).toContain('from-dotenv');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('direnv version')).toMatchObject({ status: SpawnStatus.ERROR });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('direnv hook');
      },
    });
  });
});
