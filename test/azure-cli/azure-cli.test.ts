import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('azure-cli resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // The GitHub runners come with the Azure CLI (Homebrew on macOS, Microsoft's apt repository on Ubuntu). Uninstall
  // it so the test installs it itself and the destroy can check that it's gone. The runner's apt repository stays,
  // and Codify uses it.
  beforeAll(async () => {
    await testSpawn('az extension remove --name ssh');
    await testSpawn('az extension remove --name account');
    if (TestUtils.isMacOS()) {
      await testSpawn('brew uninstall --ignore-dependencies --force azure-cli');
    } else {
      await testSpawn('env DEBIAN_FRONTEND=noninteractive apt-get remove -y azure-cli', { requiresRoot: true });
    }
  }, 300_000);

  // Signing in needs a browser and an Azure account, so interactiveLogin and subscription are left out
  it('Installs the Azure CLI with an extension, adds another extension and uninstalls it', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'azure-cli',
      extensions: ['ssh'],
    }], {
      validateApply: async () => {
        expect(await testSpawn('az version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const { data } = await testSpawn('az extension list --query "[].name" -o tsv');
        expect(data).toContain('ssh');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'azure-cli',
          extensions: ['ssh', 'account'],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const { data } = await testSpawn('az extension list --query "[].name" -o tsv');
          const names = data.split('\n').map((line) => line.trim());
          expect(names).toContain('account');
          expect(names).toContain('ssh');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('az version')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
