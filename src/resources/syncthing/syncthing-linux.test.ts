import { describe, expect, it } from 'vitest';

import {
  BINARY_PATH,
  findChecksum,
  findLinuxRelease,
  parseRhelMajor,
  rpmInstallMethod,
  userUnitForBinary,
} from './syncthing-linux.js';

// Trimmed down https://upgrades.syncthing.net/meta.json
const FEED = [
  {
    tag_name: 'v2.3.0-rc.1',
    prerelease: true,
    assets: [{ name: 'syncthing-linux-amd64-v2.3.0-rc.1.tar.gz', url: 'https://release.syncthingcdn.net/v2.3.0-rc.1/syncthing-linux-amd64-v2.3.0-rc.1.tar.gz' }],
  },
  {
    tag_name: 'v2.2.0',
    prerelease: false,
    assets: [
      { name: 'sha256sum.txt.asc', url: 'https://release.syncthingcdn.net/v2.2.0/sha256sum.txt.asc' },
      { name: 'syncthing-linux-amd64-v2.2.0.tar.gz', url: 'https://release.syncthingcdn.net/v2.2.0/syncthing-linux-amd64-v2.2.0.tar.gz' },
      { name: 'syncthing-linux-arm64-v2.2.0.tar.gz', url: 'https://release.syncthingcdn.net/v2.2.0/syncthing-linux-arm64-v2.2.0.tar.gz' },
      { name: 'syncthing-macos-arm64-v2.2.0.zip', url: 'https://release.syncthingcdn.net/v2.2.0/syncthing-macos-arm64-v2.2.0.zip' },
    ],
    html_url: 'https://github.com/syncthing/syncthing/releases/tag/v2.2.0',
  },
];

const CHECKSUMS = `-----BEGIN PGP SIGNED MESSAGE-----
Hash: SHA256

caa7a703a80e96be916afc762b38892b6b507a248947aa85fa0338d3a5608388  stdiscosrv-linux-amd64-v2.2.0.tar.gz
7482a95771c7ac7adf1b59dd1c471ca11ab54387c35557a209d09a7b363dcda4  syncthing-linux-amd64-v2.2.0.tar.gz
b318c3e4952685cc339587a5039a704e5f6c74fe39dd734b5623306f83ae4a36  syncthing-linux-arm64-v2.2.0.tar.gz
-----BEGIN PGP SIGNATURE-----
`;

// From the v2.2.0 release archive
const UNIT = `[Unit]
Description=Syncthing - Open Source Continuous File Synchronization

[Service]
ExecStart=/usr/bin/syncthing serve --no-browser --no-restart
Restart=on-failure

[Install]
WantedBy=default.target
`;

describe('parseRhelMajor', () => {
  it('reads the major version on RHEL and its rebuilds', () => {
    expect(parseRhelMajor('9\n')).toBe(9);
    expect(parseRhelMajor('10')).toBe(10);
  });

  it('is undefined on Fedora, where the macro isn\'t defined', () => {
    expect(parseRhelMajor('%rhel')).toBeUndefined();
    expect(parseRhelMajor('')).toBeUndefined();
  });
});

describe('rpmInstallMethod', () => {
  it('installs the package when dnf has it (Fedora, or EPEL already enabled)', () => {
    expect(rpmInstallMethod({ packageAvailable: true })).toBe('package');
    expect(rpmInstallMethod({ packageAvailable: true, rhelMajor: 9 })).toBe('package');
  });

  it('enables EPEL on RHEL 10 and later', () => {
    expect(rpmInstallMethod({ packageAvailable: false, rhelMajor: 10 })).toBe('epel');
    expect(rpmInstallMethod({ packageAvailable: false, rhelMajor: 11 })).toBe('epel');
  });

  it('uses the release binary on RHEL 8 and 9, and when nothing else is known', () => {
    expect(rpmInstallMethod({ packageAvailable: false, rhelMajor: 9 })).toBe('binary');
    expect(rpmInstallMethod({ packageAvailable: false, rhelMajor: 8 })).toBe('binary');
    expect(rpmInstallMethod({ packageAvailable: false })).toBe('binary');
  });
});

describe('findLinuxRelease', () => {
  it('picks the newest stable release for the architecture', () => {
    expect(findLinuxRelease(FEED, 'amd64')).toEqual({
      checksumsUrl: 'https://release.syncthingcdn.net/v2.2.0/sha256sum.txt.asc',
      name: 'syncthing-linux-amd64-v2.2.0.tar.gz',
      url: 'https://release.syncthingcdn.net/v2.2.0/syncthing-linux-amd64-v2.2.0.tar.gz',
      version: 'v2.2.0',
    });
    expect(findLinuxRelease(FEED, 'arm64').name).toBe('syncthing-linux-arm64-v2.2.0.tar.gz');
  });

  it('fails on an unexpected feed', () => {
    expect(() => findLinuxRelease({}, 'amd64')).toThrow();
    expect(() => findLinuxRelease([FEED[0]], 'amd64')).toThrow('no stable release');
    expect(() => findLinuxRelease([{ ...FEED[1], assets: [] }], 'amd64')).toThrow('has no');
  });
});

describe('findChecksum', () => {
  it('finds the checksum of the archive in the signed checksum file', () => {
    expect(findChecksum(CHECKSUMS, 'syncthing-linux-amd64-v2.2.0.tar.gz'))
      .toBe('7482a95771c7ac7adf1b59dd1c471ca11ab54387c35557a209d09a7b363dcda4');
  });

  it('fails when the file isn\'t listed', () => {
    expect(() => findChecksum(CHECKSUMS, 'syncthing-linux-386-v2.2.0.tar.gz')).toThrow();
  });
});

describe('userUnitForBinary', () => {
  it('points the unit at the installed binary', () => {
    const unit = userUnitForBinary(UNIT, BINARY_PATH);
    expect(unit).toContain('ExecStart=/usr/local/bin/syncthing serve --no-browser --no-restart');
    expect(unit).not.toContain('/usr/bin/syncthing');
  });

  it('fails on an unexpected unit', () => {
    expect(() => userUnitForBinary('[Service]\nExecStart=/opt/syncthing\n', BINARY_PATH)).toThrow();
  });
});
