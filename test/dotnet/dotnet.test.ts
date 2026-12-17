import { SpawnStatus } from '@codifycli/plugin-core';
import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import { ResourceOperation } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { TestUtils } from '../test-utils.js';

describe('dotnet resource integration tests', async () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Installs the .NET SDK, a global tool, and removes them', { timeout: 900000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'dotnet',
      sdkVersions: ['lts'],
      telemetryOptOut: true,
    }], {
      validateApply: async () => {
        const { status, data } = await testSpawn('dotnet --list-sdks');
        expect(status).toBe(SpawnStatus.SUCCESS);
        expect(data).toContain(path.join(os.homedir(), '.dotnet', 'sdk'));
        // Codify's dotnet comes first on PATH
        expect((await testSpawn('command -v dotnet')).data.trim()).toBe(path.join(os.homedir(), '.dotnet', 'dotnet'));

        expect((await testSpawn('printenv DOTNET_ROOT')).data.trim()).toBe(path.join(os.homedir(), '.dotnet'));
        expect((await testSpawn('printenv DOTNET_CLI_TELEMETRY_OPTOUT')).data.trim()).toBe('1');

        // The SDK works: create and build a console app
        const project = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-dotnet-'));
        try {
          expect(await testSpawn('dotnet new console -o app', { cwd: project })).toMatchObject({ status: SpawnStatus.SUCCESS });
          const run = await testSpawn('dotnet run --project app', { cwd: project });
          expect(run.status).toBe(SpawnStatus.SUCCESS);
          expect(run.data).toContain('Hello, World!');
        } finally {
          await fs.rm(project, { recursive: true, force: true });
        }
      },
      testModify: {
        modifiedConfigs: [{
          type: 'dotnet',
          sdkVersions: ['lts'],
          globalTools: ['dotnet-ef'],
          telemetryOptOut: false,
        }],
        validateModify: async (plans) => {
          expect(plans[0]).toMatchObject({ operation: ResourceOperation.MODIFY });

          const { status, data } = await testSpawn('dotnet-ef --version');
          expect(status).toBe(SpawnStatus.SUCCESS);
          expect(data).toMatch(/\d+\.\d+\.\d+/);

          const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
          expect(rc).not.toContain('DOTNET_CLI_TELEMETRY_OPTOUT');
        },
      },
      validateDestroy: async () => {
        // CI images can ship their own dotnet (Ubuntu's in /usr/bin): only Codify's in ~/.dotnet has to be gone
        const which = await testSpawn('command -v dotnet');
        expect(which.status === SpawnStatus.ERROR || !which.data.includes('.dotnet/dotnet')).toBe(true);
        expect(await testSpawn('dotnet-ef --version')).toMatchObject({ status: SpawnStatus.ERROR });

        const rc = await fs.readFile(TestUtils.getPrimaryShellRc(), 'utf8');
        expect(rc).not.toContain('DOTNET_ROOT');
        await expect(fs.access(path.join(os.homedir(), '.dotnet'))).rejects.toThrow();
      },
    });
  });
});
