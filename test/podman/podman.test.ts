import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('podman resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // GitHub's Ubuntu runners come with Podman from apt. Remove it so the test installs it itself.
  beforeAll(async () => {
    if (TestUtils.isLinux() && process.env.CI) {
      await testSpawn('apt-get remove -y podman', { requiresRoot: true });
    }
  }, 300_000);

  it.skipIf(!TestUtils.isLinux())('Installs Podman and runs a rootless container', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'podman' }], {
      validateApply: async () => {
        expect(await testSpawn('podman --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        const hello = await testSpawn('podman run --rm quay.io/podman/hello');
        expect(hello.status).toBe(SpawnStatus.SUCCESS);
        expect(hello.data).toContain('Hello Podman World');
      },
      validateDestroy: async () => {
        expect(await testSpawn('command -v podman')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  // GitHub's macOS runners are virtual machines without nested virtualization, so the Podman machine can't start
  // there: CI only checks the install
  it.skipIf(!TestUtils.isMacOS())('Installs Podman without a machine', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'podman', machine: false }], {
      validateApply: async () => {
        expect(await testSpawn('podman --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      validateDestroy: async () => {
        expect(await testSpawn('command -v podman')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });

  it.skipIf(!TestUtils.isMacOS() || Boolean(process.env.CI))('Creates the Podman machine and resizes it', { timeout: 1_800_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'podman', cpus: 2, memory: 2048 }], {
      validateApply: async () => {
        const inspect = await testSpawn('podman machine inspect --format "{{.State}} {{.Resources.CPUs}} {{.Resources.Memory}}"');
        expect(inspect.data.trim()).toBe('running 2 2048');
        expect(await testSpawn('podman run --rm quay.io/podman/hello')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{ type: 'podman', cpus: 2, memory: 3072 }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          const inspect = await testSpawn('podman machine inspect --format "{{.State}} {{.Resources.Memory}}"');
          expect(inspect.data.trim()).toBe('running 3072');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('command -v podman')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
