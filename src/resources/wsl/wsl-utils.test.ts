import { describe, expect, it } from 'vitest';

import {
  decodeWslOutput,
  distributionNames,
  findDistro,
  linuxFamily,
  needsRestart,
  parseWslListQuiet,
  parseWslListVerbose,
  setWslConfDefaultUser,
  sudoGroup,
  useraddArgs,
  wslCommand,
  wslRootArgs,
} from './wsl-utils.js';

const VERBOSE = `  NAME              STATE           VERSION
* Ubuntu            Running         2
  docker-desktop    Stopped         2
  Debian            Stopped         1
`;

describe('decodeWslOutput', () => {
  it('decodes UTF-16LE (wsl.exe writing to a pipe)', () => {
    expect(decodeWslOutput(Buffer.from('Ubuntu\r\nDebian\r\n', 'utf16le'))).toBe('Ubuntu\r\nDebian\r\n');
  });

  it('decodes UTF-16LE with a byte order mark', () => {
    const bom = Buffer.from([0xFF, 0xFE]);
    expect(decodeWslOutput(Buffer.concat([bom, Buffer.from('Ubuntu', 'utf16le')]))).toBe('Ubuntu');
  });

  it('decodes UTF-8 (WSL_UTF8=1, or a Linux program)', () => {
    expect(decodeWslOutput(Buffer.from('kevin\n', 'utf8'))).toBe('kevin\n');
    expect(decodeWslOutput(Buffer.from('Grüße\n', 'utf8'))).toBe('Grüße\n');
  });

  it('drops stray NULs from strings that were decoded as UTF-8', () => {
    expect(decodeWslOutput('U\0b\0u\0n\0t\0u\0')).toBe('Ubuntu');
  });

  it('handles empty output', () => {
    expect(decodeWslOutput(Buffer.alloc(0))).toBe('');
  });
});

describe('parseWslListVerbose', () => {
  it('parses the distros, their state, version and the default', () => {
    expect(parseWslListVerbose(VERBOSE)).toEqual([
      { isDefault: true, name: 'Ubuntu', state: 'Running', version: 2 },
      { isDefault: false, name: 'docker-desktop', state: 'Stopped', version: 2 },
      { isDefault: false, name: 'Debian', state: 'Stopped', version: 1 },
    ]);
  });

  it('ignores a localized header and blank lines', () => {
    const german = '  NAME      STATUS          VERSION\r\n* Ubuntu    Wird ausgeführt 2\r\n\r\n';
    // The state has a space in German: the version is still last
    expect(parseWslListVerbose(german)).toEqual([{ isDefault: true, name: 'Ubuntu', state: 'Wird ausgeführt', version: 2 }]);
    expect(parseWslListVerbose('  NAME   ZUSTAND   VERSION\r\n* Ubuntu   Beendet   2\r\n'))
      .toEqual([{ isDefault: true, name: 'Ubuntu', state: 'Beendet', version: 2 }]);
  });

  it('returns nothing for the "no installed distributions" message', () => {
    expect(parseWslListVerbose('Windows Subsystem for Linux has no installed distributions.\n')).toEqual([]);
  });
});

describe('parseWslListQuiet', () => {
  it('returns the names', () => {
    expect(parseWslListQuiet('Ubuntu\r\ndocker-desktop\r\n\r\n')).toEqual(['Ubuntu', 'docker-desktop']);
  });
});

describe('findDistro', () => {
  it('matches names without case', () => {
    const distros = parseWslListVerbose(VERBOSE);
    expect(findDistro(distros, 'ubuntu')?.name).toBe('Ubuntu');
    expect(findDistro(['Ubuntu-24.04'], 'UBUNTU-24.04')).toBe('Ubuntu-24.04');
    expect(findDistro(distros, 'Fedora')).toBeUndefined();
  });
});

describe('needsRestart', () => {
  it('reads the exit codes Windows uses for a pending restart', () => {
    expect(needsRestart(3010, '')).toBe(true);
    expect(needsRestart(1641, '')).toBe(true);
  });

  it('reads the message of wsl --install', () => {
    expect(needsRestart(0, 'The requested operation is successful. Changes will not be effective until the system is rebooted.')).toBe(true);
    expect(needsRestart(0, 'A restart is required to complete the installation.')).toBe(true);
  });

  it('is false for a plain success', () => {
    expect(needsRestart(0, 'The operation completed successfully.')).toBe(false);
  });
});

describe('linuxFamily and sudoGroup', () => {
  it('Debian and Ubuntu give sudo to the sudo group', () => {
    expect(linuxFamily('ID=ubuntu\nID_LIKE=debian\n')).toBe('debian');
    expect(linuxFamily('ID=kali\nID_LIKE=debian\n')).toBe('debian');
    expect(sudoGroup('debian')).toBe('sudo');
  });

  it('rpm and Arch based distros use wheel', () => {
    expect(linuxFamily('ID=fedora\n')).toBe('rpm');
    expect(linuxFamily('ID="almalinux"\nID_LIKE="rhel centos fedora"\n')).toBe('rpm');
    expect(linuxFamily('ID="opensuse-tumbleweed"\nID_LIKE="opensuse suse"\n')).toBe('rpm');
    expect(linuxFamily('ID=arch\n')).toBe('arch');
    expect(sudoGroup('rpm')).toBe('wheel');
    expect(sudoGroup('arch')).toBe('wheel');
  });

  it('anything else is other', () => {
    expect(linuxFamily('ID=alpine\n')).toBe('other');
    expect(linuxFamily('')).toBe('other');
  });
});

describe('commands', () => {
  it('quotes only what needs it', () => {
    expect(wslCommand(['--install', '-d', 'Ubuntu-24.04', '--no-launch'])).toBe('wsl.exe --install -d Ubuntu-24.04 --no-launch');
    expect(wslCommand(['-d', 'Ubuntu', '-e', 'echo', 'it\'s here'])).toBe('wsl.exe -d Ubuntu -e echo \'it\'\'s here\'');
  });

  it('runs programs as root with -e, without --, with the sbin folders in the PATH (useradd is in /usr/sbin)', () => {
    expect(wslRootArgs('Ubuntu', useraddArgs('kevin', 'sudo'))).toEqual([
      '-d', 'Ubuntu', '-u', 'root', '-e',
      '/usr/bin/env', 'PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin',
      'useradd', '-m', '-s', '/bin/bash', '-G', 'sudo', 'kevin',
    ]);
  });
});

describe('setWslConfDefaultUser', () => {
  it('creates the section in an empty file', () => {
    expect(setWslConfDefaultUser('', 'kevin')).toBe('[user]\ndefault=kevin\n');
  });

  it('adds the section after the others', () => {
    expect(setWslConfDefaultUser('[boot]\nsystemd=true\n', 'kevin')).toBe('[boot]\nsystemd=true\n\n[user]\ndefault=kevin\n');
  });

  it('replaces the default user and keeps the rest', () => {
    const conf = '[boot]\r\nsystemd=true\r\n[user]\r\ndefault=root\r\n[network]\r\nhostname=box\r\n';
    expect(setWslConfDefaultUser(conf, 'kevin')).toBe('[boot]\nsystemd=true\n[user]\ndefault=kevin\n[network]\nhostname=box\n');
  });

  it('adds default to an existing [user] section', () => {
    expect(setWslConfDefaultUser('[user]\n[boot]\nsystemd=true\n', 'kevin')).toBe('[user]\ndefault=kevin\n[boot]\nsystemd=true\n');
  });
});

describe('distributionNames', () => {
  it('lists the default of each family first, then the versions and the legacy distros, without duplicates', () => {
    expect(distributionNames({
      Default: 'Ubuntu',
      Distributions: [{ Name: 'Ubuntu' }, { Name: 'OracleLinux_9_5' }],
      ModernDistributions: {
        Debian: [{ Default: true, Name: 'Debian' }],
        Ubuntu: [{ Default: true, Name: 'Ubuntu' }, { Default: false, Name: 'Ubuntu-24.04' }],
      },
    })).toEqual(['Ubuntu', 'Debian', 'Ubuntu-24.04', 'OracleLinux_9_5']);
  });
});

describe('registryDefaultUserScript', () => {
  it('sets the default user and marks the first-launch setup done in the distro\'s key', async () => {
    const { registryDefaultUserScript } = await import('./wsl-utils.js');
    const script = registryDefaultUserScript("O'Brien-24.04", 1000);
    expect(script).toContain(String.raw`'HKCU:\Software\Microsoft\Windows\CurrentVersion\Lxss'`);
    expect(script).toContain("DistributionName -eq 'O''Brien-24.04'");
    expect(script).toContain('-Name DefaultUid -Value 1000 -Type DWord');
    expect(script).toContain('-Name RunOOBE -Value 0 -Type DWord');
    expect(script.split('\n')).toHaveLength(6);
  });
});
