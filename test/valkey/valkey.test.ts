import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Valkey integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  // Packaged from Debian 13 and Ubuntu 24.10
  const unsupported = Utils.isLinux() && Utils.isDebianBased()
    && (await testSpawn('apt-cache show valkey-server')).status !== SpawnStatus.SUCCESS;

  it.skipIf(unsupported)('Installs Valkey with settings, a password and a port', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'valkey',
      settings: { maxmemory: '64mb', 'maxmemory-policy': 'allkeys-lru' },
    }], {
      validateApply: async () => {
        expect((await testSpawn('valkey-cli PING')).data).toContain('PONG');
        expect((await testSpawn('valkey-cli CONFIG GET maxmemory')).data).toContain('67108864');
        expect((await testSpawn('valkey-cli CONFIG GET maxmemory-policy')).data).toContain('allkeys-lru');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'valkey',
          port: 6380,
          password: 'codify-pass',
          settings: { maxmemory: '64mb', 'maxmemory-policy': 'allkeys-lru', appendonly: true },
        }],
        validateModify: async () => {
          const cli = 'valkey-cli -p 6380 --no-auth-warning -a codify-pass';
          expect((await testSpawn(`${cli} PING`)).data).toContain('PONG');
          expect((await testSpawn(`${cli} CONFIG GET appendonly`)).data).toContain('yes');
          // Without the password
          expect((await testSpawn('valkey-cli -p 6380 GET foo')).data).toContain('NOAUTH');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('which valkey-server')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
