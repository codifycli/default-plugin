import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('minikube resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const minikubeHome = path.join(os.homedir(), '.minikube');

  // Right after the docker resource adds the user to the docker group, only sg reaches the daemon in this session
  const minikube = (args: string) => testSpawn(`docker info >/dev/null 2>&1 && minikube ${args} || sg docker -c ${JSON.stringify(`minikube ${args}`)}`);

  // The Linux runners come with minikube in /usr/local/bin. Remove it (and any cluster) so the test installs it itself.
  beforeAll(async () => {
    await testSpawn('minikube delete --all --purge');
    if (TestUtils.isMacOS()) {
      await testSpawn('brew uninstall --ignore-dependencies --force minikube');
    }

    await testSpawn('rm -f /usr/local/bin/minikube', { requiresRoot: true });
    await fs.rm(minikubeHome, { recursive: true, force: true });

    // Docker for the docker driver (the newer Linux runner images don't come with it)
    if (TestUtils.isLinux()) {
      await PluginTester.install(pluginPath, [{ type: 'docker' }]);
    }
  }, 900_000);

  afterAll(async () => {
    if (TestUtils.isLinux()) {
      await PluginTester.uninstall(pluginPath, [{ type: 'docker' }]);
    }
  }, 600_000);

  // The Linux runners have Docker. The macOS runners can't run Docker or virtual machines, so the cluster test is Linux only.
  it.skipIf(!TestUtils.isLinux())('Starts a cluster in Docker with an addon, stops it and deletes it', { timeout: 1_200_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'minikube',
      driver: 'docker',
      cpus: 2,
      memory: '3g',
      addons: ['metrics-server'],
    }], {
      validateApply: async () => {
        expect(await minikube('status')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const memory = await testSpawn('minikube config get memory');
        expect(memory.data.trim()).toBe('3g');

        const addons = await minikube('addons list -o json');
        expect(JSON.parse(addons.data.slice(addons.data.indexOf('{')))['metrics-server'].Status).toBe('enabled');

        // minikube start points kubectl at the cluster
        const kubeconfig = await fs.readFile(path.join(os.homedir(), '.kube', 'config'), 'utf8');
        expect(kubeconfig).toMatch(/^current-context: minikube$/m);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'minikube',
          driver: 'docker',
          cpus: 2,
          memory: '4096',
          addons: ['metrics-server'],
          start: false,
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          // minikube status exits with a non zero code for a stopped cluster
          expect(await minikube('status')).toMatchObject({ status: SpawnStatus.ERROR });

          const memory = await testSpawn('minikube config get memory');
          expect(memory.data.trim()).toBe('4096');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('minikube version')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await fs.stat(minikubeHome).catch(() => null)).toBeNull();
      },
    });
  });

  it.skipIf(!TestUtils.isMacOS())('Installs minikube with saved settings and uninstalls it', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'minikube',
      driver: 'docker',
      cpus: 2,
      memory: '4g',
      start: false,
    }], {
      validateApply: async () => {
        expect(await testSpawn('minikube version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        const driver = await testSpawn('minikube config get driver');
        expect(driver.data.trim()).toBe('docker');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'minikube',
          driver: 'docker',
          cpus: 3,
          memory: '4g',
          start: false,
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          const cpus = await testSpawn('minikube config get cpus');
          expect(cpus.data.trim()).toBe('3');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('minikube version')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
