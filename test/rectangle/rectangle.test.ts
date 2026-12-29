import { SpawnStatus, Utils } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

describe('Rectangle integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const read = async (key: string) => (await testSpawn(`defaults read com.knollsoft.Rectangle ${key}`)).data.trim();

  it.skipIf(!Utils.isMacOS())('Installs Rectangle and sets its preferences', { timeout: 600_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'rectangle',
      launchOnLogin: true,
      shortcuts: 'recommended',
      dragToSnap: true,
      gapSize: 8,
      settings: { subsequentExecutionMode: 2 },
    }], {
      validateApply: async () => {
        expect(await testSpawn('test -d /Applications/Rectangle.app')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await read('launchOnLogin')).toBe('1');
        expect(await read('alternateDefaultShortcuts')).toBe('1');
        expect(await read('windowSnapping')).toBe('1');
        expect(await read('gapSize')).toBe('8');
        expect(await read('subsequentExecutionMode')).toBe('2');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'rectangle',
          launchOnLogin: false,
          shortcuts: 'spectacle',
          dragToSnap: false,
          gapSize: 4,
          settings: { subsequentExecutionMode: 0, almostMaximizeWidth: 0.85 },
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          expect(await read('launchOnLogin')).toBe('0');
          expect(await read('alternateDefaultShortcuts')).toBe('0');
          expect(await read('windowSnapping')).toBe('2');
          expect(await read('gapSize')).toBe('4');
          expect(await read('subsequentExecutionMode')).toBe('0');
          expect(await read('almostMaximizeWidth')).toBe('0.85');
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('test -d /Applications/Rectangle.app')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('defaults read com.knollsoft.Rectangle gapSize')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
