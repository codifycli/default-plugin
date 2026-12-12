import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('php resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  // The GitHub runners come with PHP and Composer (PHP from Ondřej Surý's PPA on Linux, Homebrew on macOS). Remove them
  // so the test installs PHP itself and the destroy can check that it's gone.
  beforeAll(async () => {
    if (TestUtils.isMacOS()) {
      await testSpawn('brew uninstall --ignore-dependencies --force composer php');
    } else {
      await testSpawn("env DEBIAN_FRONTEND=noninteractive apt-get remove -y --purge 'php*' composer", { requiresRoot: true });
    }

    await testSpawn('rm -f /usr/bin/composer /usr/local/bin/composer', { requiresRoot: true });
  }, 300_000);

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
          // Declarative: packages that are no longer listed stay installed
          expect(await testSpawn('laravel --version')).toMatchObject({ status: SpawnStatus.SUCCESS });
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
