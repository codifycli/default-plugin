import { describe, expect, it } from 'vitest';

import { configPaths, installKind, linuxDownloadUrl, parseAuthtoken, removeAuthtoken } from './ngrok-utils.js';

describe('ngrok utils', () => {
  it('picks the Linux build', () => {
    expect(linuxDownloadUrl('x64')).toBe('https://bin.ngrok.com/c/bNyj1mQVY4c/ngrok-v3-stable-linux-amd64.tgz');
    expect(linuxDownloadUrl('arm64')).toBe('https://bin.ngrok.com/c/bNyj1mQVY4c/ngrok-v3-stable-linux-arm64.tgz');
    expect(linuxDownloadUrl('ia32')).toContain('linux-386.tgz');
    expect(() => linuxDownloadUrl('riscv64')).toThrow(/no Linux build/);
  });

  it('finds the config file', () => {
    expect(configPaths('darwin', {}, '/Users/ada')).toEqual([
      '/Users/ada/Library/Application Support/ngrok/ngrok.yml',
      '/Users/ada/.ngrok2/ngrok.yml',
    ]);
    expect(configPaths('linux', {}, '/home/ada')[0]).toBe('/home/ada/.config/ngrok/ngrok.yml');
    expect(configPaths('linux', { XDG_CONFIG_HOME: '/home/ada/cfg' }, '/home/ada')[0]).toBe('/home/ada/cfg/ngrok/ngrok.yml');
  });

  it('reads the authtoken', () => {
    expect(parseAuthtoken('version: "3"\nagent:\n    authtoken: 2abcDEF_123\n')).toBe('2abcDEF_123');
    expect(parseAuthtoken('authtoken: "2abc"\nregion: eu\n')).toBe('2abc');
    expect(parseAuthtoken('version: "3"\nagent:\n    authtoken: 2abc # from the dashboard\n')).toBe('2abc');
    expect(parseAuthtoken('version: "3"\n')).toBeNull();
    expect(parseAuthtoken('agent:\n    authtoken:\n')).toBeNull();
  });

  it('removes the authtoken and keeps the rest', () => {
    expect(removeAuthtoken('version: "3"\nagent:\n    authtoken: 2abc\n')).toBe('version: "3"\n');
    expect(removeAuthtoken('version: "3"\nagent:\n    authtoken: 2abc\n    region: eu\n'))
      .toBe('version: "3"\nagent:\n    region: eu\n');
    expect(removeAuthtoken('authtoken: 2abc\nregion: eu\n')).toBe('region: eu\n');
    expect(removeAuthtoken('version: "3"\nagent:\n    authtoken: 2abc\nendpoints:\n  - name: web\n'))
      .toBe('version: "3"\nendpoints:\n  - name: web\n');
  });

  it('tells installs apart', () => {
    expect(installKind('/opt/homebrew/Caskroom/ngrok/3.30.0,abc/ngrok')).toBe('homebrew');
    expect(installKind('/usr/local/bin/ngrok')).toBe('release');
    expect(installKind('/snap/ngrok/123/ngrok')).toBe('other');
    expect(installKind('/usr/bin/ngrok')).toBe('other');
  });
});
