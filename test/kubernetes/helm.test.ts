import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('helm resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // The GitHub runners can come with Helm (/usr/local/bin/helm on Ubuntu). Remove it so the test installs it itself
  // and the destroy can check that it's gone. Repositories from earlier runs are removed too.
  beforeAll(async () => {
    await testSpawn('helm repo remove jetstack ingress-nginx');
    if (TestUtils.isMacOS()) {
      await testSpawn('brew uninstall --ignore-dependencies --force helm');
    } else {
      await testSpawn('snap remove helm', { requiresRoot: true });
    }

    await testSpawn('rm -f /usr/local/bin/helm', { requiresRoot: true });
  }, 300_000);

  it('Installs helm with repositories and tab completion, changes them and uninstalls it', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'helm',
      shellCompletion: true,
      repositories: [{ name: 'jetstack', url: 'https://charts.jetstack.io' }],
    }], {
      validateApply: async () => {
        expect(await testSpawn('helm version --short')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const repos = await testSpawn('helm repo list');
        expect(repos.data).toContain('jetstack');
        expect(await testSpawn('helm search repo jetstack/cert-manager')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain(`helm completion ${TestUtils.getShell()}`);
        // The startup file still loads without errors with the completion line in it
        expect(await testSpawn('type helm')).toMatchObject({ status: SpawnStatus.SUCCESS });
      },
      testModify: {
        modifiedConfigs: [{
          type: 'helm',
          shellCompletion: false,
          repositories: [
            { name: 'jetstack', url: 'https://charts.jetstack.io' },
            { name: 'ingress-nginx', url: 'https://kubernetes.github.io/ingress-nginx' },
          ],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const repos = await testSpawn('helm repo list');
          expect(repos.data).toContain('ingress-nginx');
          expect(repos.data).toContain('jetstack');

          const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
          expect(rc).not.toContain('helm completion');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('helm version --short')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
