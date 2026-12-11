import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('gcloud resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // Signing in needs a browser, so these tests leave interactiveLogin and applicationDefaultCredentials out
  it('Installs gcloud with components and a project, changes them and uninstalls it', { timeout: 900000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'gcloud',
      components: ['kubectl'],
      project: 'codify-test-project',
    }], {
      validateApply: async () => {
        expect(await testSpawn('gcloud --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        // kubectl comes from the SDK's bin folder, which Codify put on PATH
        expect(await testSpawn('kubectl version --client')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const project = await testSpawn('gcloud config get-value project');
        expect(project.data).toContain('codify-test-project');

        const contents = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(contents).toMatch(/google-cloud-sdk\/bin/);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'gcloud',
          components: ['kubectl', 'gke-gcloud-auth-plugin'],
          project: 'codify-test-project-2',
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          expect(await testSpawn('gke-gcloud-auth-plugin --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

          const project = await testSpawn('gcloud config get-value project');
          expect(project.data).toContain('codify-test-project-2');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('gcloud --version')).toMatchObject({ status: SpawnStatus.ERROR });

        const contents = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(contents).not.toMatch(/google-cloud-sdk\/bin/);
      },
    });
  });
});
