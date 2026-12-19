import { describe, expect, it } from 'vitest';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import os from 'node:os';

describe('Test docker', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Can install docker', { timeout: 300000 }, async () => {
    await PluginTester.fullTest(pluginPath, [
      { type: 'docker' },
    ], {
      validateApply: async () => {
        expect(await testSpawn('which docker')).toMatchObject({ status: SpawnStatus.SUCCESS });

        if (Utils.isLinux()) {
          const group = await testSpawn('getent group docker');
          expect(group.data.trim().split(':')[3]?.split(',')).toContain(os.userInfo().username);
        }

      },
      validateDestroy: async () => {
        expect(await testSpawn('which docker')).toMatchObject({ status: SpawnStatus.ERROR });
      }
    })
  })
})
