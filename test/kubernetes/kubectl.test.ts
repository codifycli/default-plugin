import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

// Two clusters that only exist on paper: switching contexts doesn't contact them
const KUBECONFIG = `apiVersion: v1
kind: Config
clusters:
- name: codify-a
  cluster:
    server: https://127.0.0.1:6443
- name: codify-b
  cluster:
    server: https://127.0.0.1:7443
users:
- name: codify
  user:
    token: not-a-real-token
contexts:
- name: codify-a
  context:
    cluster: codify-a
    user: codify
- name: codify-b
  context:
    cluster: codify-b
    user: codify
current-context: ""
`;

describe('kubectl resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const kubeconfig = path.join(os.homedir(), '.kube', 'config');
  const backup = `${kubeconfig}.codify-test-backup`;

  // The GitHub runners can come with kubectl (the apt package in /usr/bin, or /usr/local/bin). Remove it so the test
  // installs it itself and the destroy can check that it's gone.
  beforeAll(async () => {
    if (TestUtils.isMacOS()) {
      await testSpawn('brew uninstall --ignore-dependencies --force kubernetes-cli');
    } else {
      await testSpawn('snap remove kubectl', { requiresRoot: true });
      await testSpawn('env DEBIAN_FRONTEND=noninteractive apt-get remove -y kubectl', { requiresRoot: true });
    }

    await testSpawn('rm -f /usr/local/bin/kubectl /usr/bin/kubectl', { requiresRoot: true });

    await fs.mkdir(path.dirname(kubeconfig), { recursive: true });
    await fs.rename(kubeconfig, backup).catch(() => {});
    await fs.writeFile(kubeconfig, KUBECONFIG, { mode: 0o600 });
  }, 300_000);

  afterAll(async () => {
    await fs.rm(kubeconfig, { force: true });
    await fs.rename(backup, kubeconfig).catch(() => {});
  });

  it('Installs kubectl with tab completion, switches contexts and uninstalls it', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'kubectl',
      shellCompletion: true,
      context: 'codify-a',
    }], {
      validateApply: async () => {
        expect(await testSpawn('kubectl version --client')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain(`kubectl completion ${TestUtils.getShell()}`);
        // The startup file still loads without errors with the completion line in it
        expect(await testSpawn('type kubectl')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const { data } = await testSpawn('kubectl config current-context');
        expect(data.trim()).toBe('codify-a');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'kubectl',
          shellCompletion: false,
          context: 'codify-b',
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
          expect(rc).not.toContain('kubectl completion');

          const { data } = await testSpawn('kubectl config current-context');
          expect(data.trim()).toBe('codify-b');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('kubectl version --client')).toMatchObject({ status: SpawnStatus.ERROR });
        // The clusters and their credentials stay
        expect(await fs.readFile(kubeconfig, 'utf8')).toContain('codify-b');
      },
    });
  });
});
