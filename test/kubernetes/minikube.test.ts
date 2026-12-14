import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('minikube resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const minikubeHome = path.join(os.homedir(), '.minikube');

  // The Linux runners come with minikube in /usr/local/bin. Remove it (and any cluster) so the test installs it itself.
  beforeAll(async () => {
    await testSpawn('minikube delete --all --purge');
    if (TestUtils.isMacOS()) {
      await testSpawn('brew uninstall --ignore-dependencies --force minikube');
    }

    await testSpawn('rm -f /usr/local/bin/minikube', { requiresRoot: true });
    await fs.rm(minikubeHome, { recursive: true, force: true });
  }, 300_000);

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
        expect(await testSpawn('minikube status')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const memory = await testSpawn('minikube config get memory');
        expect(memory.data.trim()).toBe('3g');

        const addons = await testSpawn('minikube addons list -o json');
        expect(JSON.parse(addons.data.slice(addons.data.indexOf('{')))['metrics-server'].Status).toBe('enabled');

        // minikube start points kubectl at the cluster
        const context = await testSpawn('minikube kubectl -- config current-context');
        expect(context.data).toContain('minikube');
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
          expect(await testSpawn('minikube status')).toMatchObject({ status: SpawnStatus.ERROR });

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
