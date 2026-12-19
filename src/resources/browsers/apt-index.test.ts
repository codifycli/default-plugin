import { describe, expect, it } from 'vitest';

import { compareDebianVersions, newestPackage, packagesIndexUrl, packageUrl, parsePackagesIndex } from './apt-index.js';

const INDEX = `Package: google-chrome-beta
Version: 160.0.8195.19-1
Architecture: amd64
Depends: ca-certificates, fonts-liberation,
 libasound2 (>= 1.0.17)
Filename: pool/main/g/google-chrome-beta/google-chrome-beta_160.0.8195.19-1_amd64.deb
SHA256: aaaa
Description: The web browser from Google
 Google Chrome is a browser that combines a minimal design with sophisticated technology.

Package: google-chrome-stable
Version: 159.0.8154.58-1
Architecture: amd64
Filename: pool/main/g/google-chrome-stable/google-chrome-stable_159.0.8154.58-1_amd64.deb
SHA256: 0123abcd

Package: google-chrome-stable
Version: 159.0.8154.9-1
Architecture: amd64
Filename: pool/main/g/google-chrome-stable/google-chrome-stable_159.0.8154.9-1_amd64.deb

Package: google-chrome-stable
Version: 160.0.1-1
Architecture: arm64
Filename: pool/main/g/google-chrome-stable/google-chrome-stable_160.0.1-1_arm64.deb
`;

describe('parsePackagesIndex', () => {
  it('reads every stanza, with multi-line fields', () => {
    const packages = parsePackagesIndex(INDEX);
    expect(packages).toHaveLength(4);
    expect(packages[1]).toEqual({
      architecture: 'amd64',
      filename: 'pool/main/g/google-chrome-stable/google-chrome-stable_159.0.8154.58-1_amd64.deb',
      name: 'google-chrome-stable',
      sha256: '0123abcd',
      version: '159.0.8154.58-1',
    });
  });

  it('reads Windows line endings and skips incomplete stanzas', () => {
    expect(parsePackagesIndex('Package: a\r\nVersion: 1\r\nFilename: a.deb\r\n\r\nPackage: b\r\n')).toHaveLength(1);
    expect(parsePackagesIndex('')).toEqual([]);
  });
});

describe('newestPackage', () => {
  it('picks the newest version for the architecture, comparing numbers as numbers', () => {
    const packages = parsePackagesIndex(INDEX);
    expect(newestPackage(packages, 'google-chrome-stable', 'amd64')?.version).toBe('159.0.8154.58-1');
    expect(newestPackage(packages, 'google-chrome-stable', 'arm64')?.version).toBe('160.0.1-1');
  });

  it('is undefined when the repository has no build for the architecture', () => {
    expect(newestPackage(parsePackagesIndex(INDEX), 'google-chrome-stable', 'armhf')).toBeUndefined();
    expect(newestPackage(parsePackagesIndex(INDEX), 'microsoft-edge-stable', 'amd64')).toBeUndefined();
  });
});

describe('compareDebianVersions', () => {
  it.each([
    ['1.0', '1.0', 0],
    ['1.10', '1.9', 1],
    ['1.0~beta1', '1.0', -1],
    ['1.0', '1.0+dfsg', -1],
    ['1:1.0', '2.0', 1],
    ['1.0-2', '1.0-10', -1],
    ['155.0.4283.62-1', '128.0.2739.22-1', 1],
    ['1.91.171', '1.91.168', 1],
    ['1.0a', '1.0', 1],
    ['001.2', '1.2', 0],
  ])('%s vs %s', (a, b, sign) => {
    expect(Math.sign(compareDebianVersions(a, b))).toBe(sign);
    expect(Math.sign(compareDebianVersions(b, a))).toBe(sign === 0 ? 0 : -sign);
  });
});

describe('URLs', () => {
  const repo = { component: 'main', suite: 'stable', url: 'https://dl.google.com/linux/chrome/deb/' };

  it('builds the index and package URLs', () => {
    expect(packagesIndexUrl(repo, 'arm64')).toBe('https://dl.google.com/linux/chrome/deb/dists/stable/main/binary-arm64/Packages');
    expect(packageUrl(repo, { architecture: 'amd64', filename: 'pool/main/x.deb', name: 'x', version: '1' }))
      .toBe('https://dl.google.com/linux/chrome/deb/pool/main/x.deb');
  });
});
