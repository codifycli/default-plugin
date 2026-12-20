import { describe, expect, it } from 'vitest';

import {
  aptPackagesUrl,
  aptRepositories,
  aptSources,
  findBrewFormula,
  indexHasPackage,
  parseOsRelease,
  readConfigPort,
  releaseSeries,
  rpmReleases,
  rpmRepoFile,
  setConfigPort,
} from './mongodb-utils.js';

const BREW_CONFIG = `systemLog:
  destination: file
  path: /opt/homebrew/var/log/mongodb/mongo.log
  logAppend: true
storage:
  dbPath: /opt/homebrew/var/mongodb
net:
  bindIp: 127.0.0.1, ::1
  ipv6: true
`;

const LINUX_CONFIG = `# mongod.conf

storage:
  dbPath: /var/lib/mongodb

# network interfaces
net:
  port: 27017
  bindIp: 127.0.0.1

processManagement:
  timeZoneInfo: /usr/share/zoneinfo
`;

describe('mongodb utils', () => {
  it('finds the server formula in brew list', () => {
    expect(findBrewFormula('git\nmongodb-community@8.0\nmongosh\n')).toBe('mongodb-community@8.0');
    expect(findBrewFormula('mongodb-community\n')).toBe('mongodb-community');
    expect(findBrewFormula('mongodb-database-tools\nmongosh')).toBeUndefined();
  });

  it('reads the release series', () => {
    expect(releaseSeries('db version v8.0.4\nBuild Info: {}')).toBe('8.0');
    expect(releaseSeries('7.0.15')).toBe('7.0');
    expect(releaseSeries('mongodb-community@7.0')).toBe('7.0');
    expect(releaseSeries('nothing')).toBeUndefined();
  });

  it('picks the apt repository for Ubuntu, its derivatives and Debian', () => {
    const noble = parseOsRelease('ID=ubuntu\nID_LIKE=debian\nVERSION_CODENAME=noble\nUBUNTU_CODENAME=noble\n');
    expect(aptRepositories(noble, '8.0')).toEqual([
      { component: 'multiverse', distro: 'ubuntu', suite: 'noble' },
      { component: 'multiverse', distro: 'ubuntu', suite: 'jammy' },
      { component: 'multiverse', distro: 'ubuntu', suite: 'focal' },
    ]);

    const mint = parseOsRelease('ID=linuxmint\nID_LIKE="ubuntu debian"\nVERSION_CODENAME=wilma\nUBUNTU_CODENAME=noble\n');
    expect(aptRepositories(mint, '8.0')[0]).toEqual({ component: 'multiverse', distro: 'ubuntu', suite: 'noble' });

    const trixie = parseOsRelease('ID=debian\nVERSION_CODENAME=trixie\n');
    expect(aptRepositories(trixie, '8.0').map((r) => r.suite)).toEqual(['trixie', 'bookworm']);
    expect(aptRepositories(trixie, '8.0')[0].component).toBe('main');
  });

  it('writes the apt source and its release url', () => {
    const repository = { component: 'multiverse', distro: 'ubuntu', suite: 'noble' } as const;
    expect(aptPackagesUrl(repository, '8.0', 'amd64')).toBe('https://repo.mongodb.org/apt/ubuntu/dists/noble/mongodb-org/8.0/multiverse/binary-amd64/Packages');
    expect(aptSources(repository, '8.0', 'arm64')).toContain('Suites: noble/mongodb-org/8.0\nComponents: multiverse\nArchitectures: arm64\nSigned-By: /etc/apt/keyrings/mongodb-server-8.0.asc');
  });

  it('finds a package in an apt index', () => {
    const index = 'Package: mongodb-mongosh\nVersion: 2.5.0\n\nPackage: mongodb-org\nVersion: 8.0.4\n';
    expect(indexHasPackage(index, 'mongodb-org')).toBe(true);
    expect(indexHasPackage('Package: mongodb-mongosh\nPackage: mongodb-org-tools\n', 'mongodb-org')).toBe(false);
    expect(indexHasPackage('', 'mongodb-org')).toBe(false);
  });

  it('picks the RHEL release for rpm systems', () => {
    expect(rpmReleases(parseOsRelease('ID=fedora\nVERSION_ID=41'))).toEqual(['9']);
    expect(rpmReleases(parseOsRelease('ID="rocky"\nVERSION_ID="8.10"'))).toEqual(['8', '9']);
    expect(rpmReleases(parseOsRelease('ID="almalinux"\nVERSION_ID="9.5"'))).toEqual(['9']);
    expect(rpmRepoFile('9', '8.0')).toContain('baseurl=https://repo.mongodb.org/yum/redhat/9/mongodb-org/8.0/$basearch/\ngpgcheck=1\nenabled=1\ngpgkey=https://pgp.mongodb.com/server-8.0.asc');
  });

  it('reads the port from mongod.conf', () => {
    expect(readConfigPort(LINUX_CONFIG)).toBe(27_017);
    expect(readConfigPort(BREW_CONFIG)).toBeUndefined();
    expect(readConfigPort('storage:\n  dbPath: /data\n')).toBeUndefined();
  });

  it('sets the port in mongod.conf', () => {
    const linux = setConfigPort(LINUX_CONFIG, 27_018);
    expect(readConfigPort(linux)).toBe(27_018);
    expect(linux).toBe(LINUX_CONFIG.replace('port: 27017', 'port: 27018'));

    const brew = setConfigPort(BREW_CONFIG, 27_018);
    expect(readConfigPort(brew)).toBe(27_018);
    expect(brew).toContain('net:\n  port: 27018\n  bindIp: 127.0.0.1, ::1\n  ipv6: true');

    expect(setConfigPort('storage:\n  dbPath: /data\n', 27_018)).toBe('storage:\n  dbPath: /data\n\nnet:\n  port: 27018\n');
    expect(setConfigPort('', 27_018)).toBe('net:\n  port: 27018\n');
  });
});
