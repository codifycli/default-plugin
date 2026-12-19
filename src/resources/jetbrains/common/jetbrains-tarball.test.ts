import { describe, expect, it } from 'vitest';

import { desktopEntry, parseSha256File, pickLinuxDownload, tarballInstallDir } from './jetbrains-tarball.js';

const RELEASES = {
  CL: [{
    version: '2026.3.1',
    downloads: {
      linux: { link: 'https://download.jetbrains.com/cpp/CLion-2026.3.1.tar.gz', checksumLink: 'https://download.jetbrains.com/cpp/CLion-2026.3.1.tar.gz.sha256' },
      linuxARM64: { link: 'https://download.jetbrains.com/cpp/CLion-2026.3.1-aarch64.tar.gz' },
    },
  }],
};

describe('JetBrains tarball', () => {
  it('picks the Linux download for the architecture', () => {
    expect(pickLinuxDownload(RELEASES, 'CL', false)).toEqual({
      checksumUrl: 'https://download.jetbrains.com/cpp/CLion-2026.3.1.tar.gz.sha256',
      url: 'https://download.jetbrains.com/cpp/CLion-2026.3.1.tar.gz',
      version: '2026.3.1',
    });
    expect(pickLinuxDownload(RELEASES, 'CL', true).url).toBe('https://download.jetbrains.com/cpp/CLion-2026.3.1-aarch64.tar.gz');
  });

  it('fails when there is no release', () => {
    expect(() => pickLinuxDownload({ CL: [] }, 'CL', false)).toThrow('no Linux download');
    expect(() => pickLinuxDownload({}, 'GO', false)).toThrow('no Linux download');
  });

  it('reads the hash of a .sha256 file', () => {
    const hash = 'a'.repeat(64);
    expect(parseSha256File(`${hash} *CLion-2026.3.1.tar.gz\n`)).toBe(hash);
    expect(parseSha256File('not a hash')).toBeUndefined();
  });

  it('writes a launcher entry pointing into the install directory', () => {
    const product = { displayName: 'CLion', installName: 'clion', launcher: 'clion', linuxCommand: 'clion', productCode: 'CL' };
    expect(tarballInstallDir(product)).toBe('/opt/jetbrains/clion');
    expect(desktopEntry(product)).toContain('Exec=/opt/jetbrains/clion/bin/clion.sh %f');
    expect(desktopEntry(product)).toContain('Icon=/opt/jetbrains/clion/bin/clion.svg');
  });
});
