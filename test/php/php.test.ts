import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('php resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs PHP, Composer and global tools, changes the tools and uninstalls it', { timeout: 900000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'php',
      globalPackages: ['laravel/installer'],
    }], {
      validateApply: async () => {
        expect(await testSpawn('php --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('composer --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        // The extensions a new Laravel app needs
        const modules = await testSpawn('php -m');
        for (const extension of ['mbstring', 'pdo_sqlite', 'xml', 'ctype', 'tokenizer']) {
          expect(modules.data.toLowerCase()).toContain(extension);
        }

        // Composer's global vendor/bin is on PATH, so the installer's command runs
        expect(await testSpawn('laravel --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        const contents = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(contents).toMatch(/composer\/vendor\/bin/);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'php',
          globalPackages: ['phpstan/phpstan'],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });
          expect(await testSpawn('phpstan --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
          expect(await testSpawn('laravel --version')).toMatchObject({ status: SpawnStatus.ERROR });
        },
      },
      validateDestroy: async () => {
        expect(await testSpawn('php --version')).toMatchObject({ status: SpawnStatus.ERROR });
        expect(await testSpawn('composer --version')).toMatchObject({ status: SpawnStatus.ERROR });

        const contents = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(contents).not.toMatch(/composer\/vendor\/bin/);
      },
    });
  });
});
