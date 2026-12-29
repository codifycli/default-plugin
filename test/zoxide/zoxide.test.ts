import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('zoxide resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const project = path.join(os.homedir(), 'codify-zoxide-test', 'my-zoxide-project');

  afterAll(async () => {
    await fs.rm(path.join(os.homedir(), 'codify-zoxide-test'), { recursive: true, force: true });
  });

  it('Installs zoxide, hooks it into the shell and can replace cd', { timeout: 300000 }, async () => {
    await fs.mkdir(project, { recursive: true });

    await PluginTester.fullTest(pluginPath, [{
      type: 'zoxide',
    }], {
      validateApply: async () => {
        expect(await testSpawn('zoxide --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain(`eval "$(zoxide init ${TestUtils.getShell()})"`);

        // zoxide learns a folder, then z jumps to it from anywhere with part of its name
        expect(await testSpawn(`zoxide add ${project}`)).toMatchObject({ status: SpawnStatus.SUCCESS });
        const { status, data } = await testSpawn('cd / && z zoxide-proj && pwd');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data).toContain(project);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'zoxide',
          command: 'cd',
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
          expect(rc).toContain(`eval "$(zoxide init ${TestUtils.getShell()} --cmd cd)"`);
          expect(rc.match(/zoxide init/g)).toHaveLength(1);

          // cd still changes into real folders, and jumps when the name isn't a folder here
          const { status, data } = await testSpawn('cd / && cd zoxide-proj && pwd');
          expect(status).toBe(SpawnStatus.SUCCESS);
          expect(data).toContain(project);
          expect((await testSpawn('cd / && cd tmp && pwd')).data).toContain('/tmp');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('zoxide --version')).toMatchObject({ status: SpawnStatus.ERROR });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('zoxide init');
      },
    });
  });
});
