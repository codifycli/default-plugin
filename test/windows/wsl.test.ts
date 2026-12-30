import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

/**
 * Needs WSL 2, which needs nested virtualization: GitHub's standard windows-latest runners don't reliably have it, so
 * this runs on a larger or self-hosted runner, or a Windows VM. WSL itself should already be installed: installing it
 * asks for a restart, which a test can't survive.
 */
describe('wsl integration tests', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  // A distro the machine doesn't have yet, removed again at the end
  const distribution = 'Debian';

  it('Installs a distro with a user, changes the user and unregisters it', { timeout: 1_800_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'wsl',
      distribution,
      username: 'codify',
      password: 'codify-test-password',
      setDefault: false,
    }], {
      validateApply: async () => {
        const list = await powershell('wsl.exe --list --quiet');
        expect(list.output).toContain(distribution);

        const user = await powershell(`wsl.exe -d ${distribution} -e id -un`);
        expect(user.output.trim()).toBe('codify');

        const groups = await powershell(`wsl.exe -d ${distribution} -e id -nG`);
        expect(groups.output).toContain('sudo');

        // The password was set: sudo accepts it (piped inside Linux, so no CRLF from PowerShell)
        const sudo = await powershell(`wsl.exe -d ${distribution} -u codify -e sh -c 'echo codify-test-password | sudo -S -k true'`);
        expect(sudo.exitCode).toBe(0);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'wsl',
          distribution,
          username: 'codify2',
          password: 'codify-test-password',
          setDefault: false,
        }],
        validateModify: async () => {
          const user = await powershell(`wsl.exe -d ${distribution} -e id -un`);
          expect(user.output.trim()).toBe('codify2');
        },
      },
      validateDestroy: async () => {
        const list = await powershell('wsl.exe --list --quiet');
        expect(list.output).not.toContain(distribution);
      },
    });
  });
});
