import { Utils } from '@codifycli/plugin-core';
import { PluginTester } from '@codifycli/plugin-test';
import fs from 'node:fs/promises';
import os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';

import { powershell } from './windows-spawn.js';

describe('ssh integration tests (Windows)', { skip: !Utils.isWindows() }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  const sshDir = path.join(os.homedir(), '.ssh');

  it('Creates a key without a passphrase, then changes its comment', { timeout: 300_000 }, async () => {
    const keyFile = path.join(sshDir, 'codify_windows_test');
    await PluginTester.fullTest(pluginPath, [{
      type: 'ssh-key',
      fileName: 'codify_windows_test',
      keyType: 'ed25519',
      comment: 'codify "windows" test',
      passphrase: '',
    }], {
      validateApply: async () => {
        await fs.access(keyFile);
        await fs.access(`${keyFile}.pub`);
        expect((await powershell(`ssh-keygen -l -f '${keyFile}'`)).output).toContain('codify "windows" test');
      },
      testModify: {
        modifiedConfigs: [{
          type: 'ssh-key',
          fileName: 'codify_windows_test',
          keyType: 'ed25519',
          comment: 'changed',
          passphrase: '',
        }],
        validateModify: async () => {
          expect((await powershell(`ssh-keygen -l -f '${keyFile}'`)).output).toContain('changed');
        },
      },
      validateDestroy: async () => {
        await expect(fs.access(keyFile)).rejects.toThrow();
      },
    });
  });

  it('Writes a host block to %USERPROFILE%\\.ssh\\config', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'ssh-config',
      hosts: [{ Host: 'codify-test-host', HostName: '10.0.0.1', User: 'deploy' }],
    }], {
      validateApply: async () => {
        expect(await fs.readFile(path.join(sshDir, 'config'), 'utf8')).toContain('Host codify-test-host');
      },
    });
  });

  // Starting the agent service needs administrator rights: run this in an elevated terminal
  it('Starts the agent and loads a key', { timeout: 300_000 }, async () => {
    const keyFile = path.join(sshDir, 'codify_windows_agent_test');
    await PluginTester.fullTest(pluginPath, [
      { type: 'ssh-key', fileName: 'codify_windows_agent_test', passphrase: '' },
      { type: 'ssh-add', path: keyFile },
    ], {
      validateApply: async () => {
        expect((await powershell('(Get-Service ssh-agent).Status')).output.trim()).toBe('Running');
        const fingerprint = (await powershell(`ssh-keygen -l -f '${keyFile}'`)).output.trim().split(' ')[1];
        expect((await powershell('ssh-add -l')).output).toContain(fingerprint);
      },
    });
  });
});
