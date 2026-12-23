import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('sdkman resource integration tests', () => {
  const pluginPath = path.resolve('./src/index.ts');
  const sdkmanDir = path.join(os.homedir(), '.sdkman');

  // Start like a new machine, without an SDKMAN from an earlier run
  beforeAll(async () => {
    await fs.rm(sdkmanDir, { recursive: true, force: true });
  });

  it('Installs SDKMAN with Gradle and Maven, pins a Maven version and uninstalls it', { timeout: 900_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'sdkman',
      candidates: ['gradle', 'maven'],
    }], {
      validateApply: async () => {
        expect(await testSpawn('sdk version')).toMatchObject({ status: SpawnStatus.SUCCESS });
        expect(await testSpawn('gradle --version')).toMatchObject({ status: SpawnStatus.SUCCESS });

        const { data } = await testSpawn('command -v mvn');
        expect(data).toContain('.sdkman/candidates/maven/');

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).toContain('sdkman-init.sh');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'sdkman',
          candidates: ['gradle', { name: 'maven', version: '3.9.9' }],
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          // The version installed last becomes the default
          const { data } = await testSpawn('mvn -v');
          expect(data).toContain('Apache Maven 3.9.9');
          expect(await fs.readdir(path.join(sdkmanDir, 'candidates', 'maven'))).toContain('3.9.9');
        },
      },
      validateDestroy: async () => {
        expect(await fs.access(sdkmanDir).then(() => true, () => false)).toBe(false);

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('sdkman-init.sh');
        expect(await testSpawn('sdk version')).toMatchObject({ status: SpawnStatus.ERROR });
      },
    });
  });
});
