import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('ngrok resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const configFile = Utils.isMacOS()
    ? path.join(os.homedir(), 'Library', 'Application Support', 'ngrok', 'ngrok.yml')
    : path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config'), 'ngrok', 'ngrok.yml');

  it('Installs ngrok, saves and changes the authtoken, then removes it', { timeout: 300000 }, async () => {
    // ngrok config add-authtoken only writes the file, so made up tokens are enough here
    await PluginTester.fullTest(pluginPath, [{
      type: 'ngrok',
      authtoken: 'codifyTestToken_first123',
    }], {
      validateApply: async () => {
        expect(await testSpawn('ngrok version')).toMatchObject({ status: SpawnStatus.SUCCESS, data: expect.stringContaining('ngrok version 3') });
        expect(await fs.readFile(configFile, 'utf8')).toContain('authtoken: codifyTestToken_first123');

        if (Utils.isLinux()) {
          expect(await testSpawn('which ngrok')).toMatchObject({ data: expect.stringContaining('/usr/local/bin/ngrok') });
        }
      },
      testModify: {
        modifiedConfigs: [{
          type: 'ngrok',
          authtoken: 'codifyTestToken_second456',
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const contents = await fs.readFile(configFile, 'utf8');
          expect(contents).toContain('authtoken: codifyTestToken_second456');
          expect(contents).not.toContain('codifyTestToken_first123');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('ngrok version')).toMatchObject({ status: SpawnStatus.ERROR });

        const contents = await fs.readFile(configFile, 'utf8').catch(() => '');
        expect(contents).not.toContain('authtoken');
      },
    });
  });
});
