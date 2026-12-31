import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

async function userVariable(name: string): Promise<string> {
  const { output } = await powershell(`(Get-Item 'HKCU:\\Environment').GetValue('${name}', '', 'DoNotExpandEnvironmentNames')`);
  return output.trim();
}

describe('env-var, env-vars and path integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');

  it('Sets, changes and removes a user environment variable', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'env-var', variable: 'CODIFY_TEST_VAR', value: '$HOME/.codify-test' }], {
      // env-var can't be imported (env-vars can), like on Linux
      skipImport: true,
      validateApply: async () => {
        expect(await userVariable('CODIFY_TEST_VAR')).toBe('%USERPROFILE%/.codify-test');
        expect((await powershell('$env:CODIFY_TEST_VAR')).output.trim()).toBe(`${os.homedir()}/.codify-test`);
      },
      testModify: {
        modifiedConfigs: [{ type: 'env-var', variable: 'CODIFY_TEST_VAR', value: 'C:\\codify-test' }],
        validateModify: async () => {
          expect(await userVariable('CODIFY_TEST_VAR')).toBe('C:\\codify-test');
        },
      },
      validateDestroy: async () => {
        expect(await userVariable('CODIFY_TEST_VAR')).toBe('');
      },
    });
  });

  it('Sets several variables', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'env-vars',
      vars: [{ variable: 'CODIFY_TEST_A', value: 'a' }, { variable: 'CODIFY_TEST_B', value: '${CODIFY_TEST_A}\\b' }],
    }], {
      validateApply: async () => {
        expect(await userVariable('CODIFY_TEST_A')).toBe('a');
        expect(await userVariable('CODIFY_TEST_B')).toBe('%CODIFY_TEST_A%\\b');
      },
      validateDestroy: async () => {
        expect(await userVariable('CODIFY_TEST_A')).toBe('');
        expect(await userVariable('CODIFY_TEST_B')).toBe('');
      },
    });
  });

  it('Adds directories to the user Path', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{ type: 'path', paths: ['~/codify-test-bin', 'C:\\codify-test-tools'], declarationsOnly: true }], {
      validateApply: async () => {
        const userPath = await userVariable('Path');
        expect(userPath.toLowerCase()).toContain(path.join(os.homedir(), 'codify-test-bin').toLowerCase());
        expect(userPath.toLowerCase()).toContain('c:\\codify-test-tools');
      },
      validateDestroy: async () => {
        expect((await userVariable('Path')).toLowerCase()).not.toContain('codify-test');
      },
    });
  });
});
