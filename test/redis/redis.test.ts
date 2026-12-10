import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Redis integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');
  // Fedora 41+ and RHEL 10 ship Valkey instead of Redis
  const unsupported = Utils.isLinux() && !Utils.isDebianBased()
    && (await testSpawn('dnf -q info redis')).status !== SpawnStatus.SUCCESS;

  it.skipIf(unsupported)('Installs Redis with settings, a password and a port', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'redis',
      settings: { maxmemory: '64mb', 'maxmemory-policy': 'allkeys-lru' },
    }], {
      validateApply: async () => {
        expect((await testSpawn('redis-cli PING')).data).toContain('PONG');
        expect((await testSpawn('redis-cli CONFIG GET maxmemory')).data).toContain('67108864');
        expect((await testSpawn('redis-cli CONFIG GET maxmemory-policy')).data).toContain('allkeys-lru');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'redis',
          port: 6380,
          password: 'codify-pass',
          settings: { maxmemory: '64mb', 'maxmemory-policy': 'allkeys-lru', appendonly: true },
        }],
        validateModify: async () => {
          const cli = 'redis-cli -p 6380 --no-auth-warning -a codify-pass';
          expect((await testSpawn(`${cli} PING`)).data).toContain('PONG');
          expect((await testSpawn(`${cli} CONFIG GET appendonly`)).data).toContain('yes');
          // Without the password
          expect((await testSpawn('redis-cli -p 6380 GET foo')).data).toContain('NOAUTH');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('which redis-server')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
