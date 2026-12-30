import { PluginTester, testSpawn } from '@codifycli/plugin-test';
import fs from 'node:fs';
import * as path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const IN_WSL = process.platform === 'linux'
  && (Boolean(process.env.WSL_DISTRO_NAME) || fs.existsSync('/proc/sys/fs/binfmt_misc/WSLInterop') || fs.existsSync('/proc/sys/fs/binfmt_misc/WSLInterop-late'));

/** Runs inside a WSL distribution only (a Windows VM with WSL, from the distro). Elsewhere wsl-conf fails validation */
describe('wsl-conf integration tests', { skip: !IN_WSL }, () => {
  const pluginPath = path.resolve('./src/index.ts');
  let original: null | string = null;

  beforeAll(() => {
    original = fs.existsSync('/etc/wsl.conf') ? fs.readFileSync('/etc/wsl.conf', 'utf8') : null;
  });

  afterAll(async () => {
    if (original !== null) {
      await testSpawn(`printf '%s' '${original.replaceAll('\'', '\'\\\'\'')}' | sudo tee /etc/wsl.conf > /dev/null`);
    }
  });

  it('Sets, changes and removes /etc/wsl.conf keys', { timeout: 300_000 }, async () => {
    await PluginTester.fullTest(pluginPath, [{
      type: 'wsl-conf',
      boot: { systemd: true },
      interop: { appendWindowsPath: false },
    }], {
      validateApply: async () => {
        const text = fs.readFileSync('/etc/wsl.conf', 'utf8');
        expect(text).toMatch(/\[boot][^[]*systemd\s*=\s*true/);
        expect(text).toMatch(/\[interop][^[]*appendWindowsPath\s*=\s*false/);
      },
      testModify: {
        modifiedConfigs: [{
          type: 'wsl-conf',
          boot: { systemd: true },
          interop: { appendWindowsPath: true },
          network: { hostname: 'codify-test' },
        }],
        validateModify: async () => {
          const text = fs.readFileSync('/etc/wsl.conf', 'utf8');
          expect(text).toMatch(/appendWindowsPath\s*=\s*true/);
          expect(text).toMatch(/\[network][^[]*hostname\s*=\s*codify-test/);
        },
      },
      validateDestroy: async () => {
        const text = fs.existsSync('/etc/wsl.conf') ? fs.readFileSync('/etc/wsl.conf', 'utf8') : '';
        expect(text).not.toContain('appendWindowsPath');
        expect(text).not.toContain('codify-test');
      },
    });
  });
});
