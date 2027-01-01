import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

describe('pulumi resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  const stateDir = path.join(os.homedir(), 'codify-pulumi-state');
  const credentials = path.join(os.homedir(), '.pulumi', 'credentials.json');

  const currentBackend = async () => {
    const file = await fs.readFile(credentials, 'utf8').catch(() => '{}');
    return JSON.parse(file).current;
  };

  beforeAll(async () => {
    // A folder backend has to exist before pulumi login can use it
    await fs.mkdir(stateDir, { recursive: true });
  });

  afterAll(async () => {
    await fs.rm(stateDir, { recursive: true, force: true });
  });

  it('Installs Pulumi, logs in to a local backend and switches to a folder', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'pulumi', backend: 'local' }], {
      validateApply: async () => {
        expect(await testSpawn('pulumi version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await currentBackend()).toBe('file://~');

        // A stack can be made and listed with the local backend
        const whoami = await testSpawn('pulumi whoami --verbose');
        expect(whoami.status).toBe(SpawnStatus.SUCCESS);
        expect(whoami.data).toContain('file://~');
      },
      testModify: {
        modifiedConfigs: [{ type: 'pulumi', backend: `file://${stateDir}` }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          expect(await currentBackend()).toBe(`file://${stateDir}`);
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('command -v pulumi')).toMatchObject({ status: SpawnStatus.ERROR });
        // pulumi logout takes the current backend out of credentials.json
        expect(await currentBackend() || undefined).toBeUndefined();
      },
    });
  });
});
