import { describe, expect, it } from 'vitest';

import {
  APT_KEY_PATH,
  CODIFY_MARKER,
  aptSources,
  aptSuite,
  azInstallKind,
  fallbackAptSuite,
  isSameSubscription,
  loginCommand,
  parseAccount,
  parseExtensionNames,
  parseOsRelease,
  rpmRepoFile,
  rpmRepository,
} from './azure-cli-utils.js';

describe('azure-cli utils', () => {
  it('parses /etc/os-release', () => {
    const release = parseOsRelease('NAME="Linux Mint"\nID=linuxmint\nID_LIKE="ubuntu debian"\nVERSION_CODENAME=xia\nUBUNTU_CODENAME=noble\n# comment\n');
    expect(release).toMatchObject({ ID: 'linuxmint', ID_LIKE: 'ubuntu debian', VERSION_CODENAME: 'xia', UBUNTU_CODENAME: 'noble' });
  });

  it('picks the apt suite, preferring the Ubuntu release a derivative is built on', () => {
    expect(aptSuite({ ID: 'ubuntu', VERSION_CODENAME: 'noble', UBUNTU_CODENAME: 'noble' })).toBe('noble');
    expect(aptSuite({ ID: 'linuxmint', VERSION_CODENAME: 'xia', UBUNTU_CODENAME: 'noble' })).toBe('noble');
    expect(aptSuite({ ID: 'debian', VERSION_CODENAME: 'bookworm' })).toBe('bookworm');
    expect(aptSuite({ ID: 'debian' })).toBeUndefined();
    expect(aptSuite({ VERSION_CODENAME: 'no spaces allowed' })).toBeUndefined();
  });

  it('falls back to the newest suite of the family', () => {
    expect(fallbackAptSuite({ ID: 'pop', ID_LIKE: 'ubuntu debian' })).toBe('noble');
    expect(fallbackAptSuite({ ID: 'debian' })).toBe('bookworm');
    expect(fallbackAptSuite({ ID: 'kali', ID_LIKE: 'debian' })).toBe('bookworm');
  });

  it('writes a deb822 source signed by its own key', () => {
    const sources = aptSources('noble', 'arm64');
    expect(sources.startsWith(CODIFY_MARKER)).toBe(true);
    expect(sources).toContain('URIs: https://packages.microsoft.com/repos/azure-cli/');
    expect(sources).toContain('Suites: noble');
    expect(sources).toContain('Architectures: arm64');
    expect(sources).toContain(`Signed-By: ${APT_KEY_PATH}`);
  });

  it('picks Microsoft\'s rpm repository by release', () => {
    expect(rpmRepository({ ID: 'rhel', VERSION_ID: '9.4' }).baseurl).toBe('https://packages.microsoft.com/rhel/9.0/prod/');
    expect(rpmRepository({ ID: 'rocky', VERSION_ID: '8.10' }).baseurl).toBe('https://packages.microsoft.com/rhel/8/prod/');
    expect(rpmRepository({ ID: 'almalinux', VERSION_ID: '10.0' })).toEqual({
      baseurl: 'https://packages.microsoft.com/rhel/10/prod/',
      gpgkey: 'https://packages.microsoft.com/keys/microsoft-2025.asc',
    });
    expect(rpmRepository({ ID: 'fedora', VERSION_ID: '42' }).baseurl).toBe('https://packages.microsoft.com/rhel/9.0/prod/');

    const file = rpmRepoFile(rpmRepository({ ID: 'rhel', VERSION_ID: '9' }));
    expect(file.startsWith(CODIFY_MARKER)).toBe(true);
    expect(file).toContain('[azure-cli]');
    expect(file).toContain('gpgcheck=1');
  });

  it('reads extension names', () => {
    const output = 'some rc output\n[{"name":"ssh","version":"2.0.6"},{"name":"azure-devops","version":"1.0.1"},{"version":"x"}]';
    expect(parseExtensionNames(output)).toEqual(['azure-devops', 'ssh']);
    expect(parseExtensionNames('[]')).toEqual([]);
    expect(parseExtensionNames('ERROR: something')).toEqual([]);
  });

  it('reads the default subscription and matches it by id or name', () => {
    const account = parseAccount('{"id":"0B1F6471-1BF0-4DDA-AEC3-CB9272F09590","name":"Contoso Production","user":{"name":"ada@contoso.com"}}');
    expect(account).toEqual({ id: '0B1F6471-1BF0-4DDA-AEC3-CB9272F09590', name: 'Contoso Production' });
    expect(isSameSubscription('0b1f6471-1bf0-4dda-aec3-cb9272f09590', account!)).toBe(true);
    expect(isSameSubscription('Contoso Production', account!)).toBe(true);
    expect(isSameSubscription('Contoso Staging', account!)).toBe(false);
    expect(parseAccount('ERROR: Please run \'az login\' to setup account.')).toBeUndefined();
  });

  it('uses the device code sign-in on Linux without a desktop', () => {
    expect(loginCommand(false, {})).toBe('az login');
    expect(loginCommand(true, { DISPLAY: ':0' })).toBe('az login');
    expect(loginCommand(true, { WAYLAND_DISPLAY: 'wayland-0' })).toBe('az login');
    expect(loginCommand(true, {})).toBe('az login --use-device-code');
  });

  it('tells how az was installed', () => {
    expect(azInstallKind('/opt/homebrew/Cellar/azure-cli/2.80.0/bin/az')).toBe('homebrew');
    expect(azInstallKind('/opt/homebrew/Caskroom/azure-cli/2.94.0/libexec/bin/az')).toBe('homebrew-cask');
    expect(azInstallKind('/usr/bin/az')).toBe('package-manager');
    expect(azInstallKind('/home/ada/.local/bin/az')).toBe('other');
    expect(azInstallKind('')).toBe('other');
  });
});
