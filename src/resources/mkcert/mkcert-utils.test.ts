import { describe, expect, it } from 'vitest';

import {
  caRootDir,
  defaultKeyFile,
  expandHome,
  installKind,
  isFingerprintListed,
  linuxDownloadUrl,
  linuxTrustFiles,
  needsRenewal,
  normalizeName,
  parseSubjectAltName,
  sameNames,
} from './mkcert-utils.js';

describe('mkcert utils', () => {
  it('finds the CA folder', () => {
    expect(caRootDir('darwin', {}, '/Users/ada')).toBe('/Users/ada/Library/Application Support/mkcert');
    expect(caRootDir('linux', {}, '/home/ada')).toBe('/home/ada/.local/share/mkcert');
    expect(caRootDir('linux', { XDG_DATA_HOME: '/data' }, '/home/ada')).toBe('/data/mkcert');
    expect(caRootDir('darwin', { CAROOT: '/opt/ca' }, '/Users/ada')).toBe('/opt/ca');
  });

  it('picks the Linux download', () => {
    expect(linuxDownloadUrl('x64')).toBe('https://dl.filippo.io/mkcert/latest?for=linux/amd64');
    expect(linuxDownloadUrl('arm64')).toBe('https://dl.filippo.io/mkcert/latest?for=linux/arm64');
    expect(() => linuxDownloadUrl('ia32')).toThrow(/no Linux release/);
  });

  it('names the Linux trust store files with the serial in decimal', () => {
    const files = linuxTrustFiles('0A');
    expect(files).toContain('/usr/local/share/ca-certificates/mkcert_development_CA_10.crt');
    expect(files).toContain('/etc/pki/ca-trust/source/anchors/mkcert_development_CA_10.pem');
    expect(files).toContain('/etc/ca-certificates/trust-source/anchors/mkcert_development_CA_10.crt');
    expect(linuxTrustFiles('9B1A2F3C4D5E6F708192A3B4C5D6E7F8')[0])
      .toBe('/usr/local/share/ca-certificates/mkcert_development_CA_206166297115869499344141053576080713720.crt');
  });

  it('finds a fingerprint in the keychain listing', () => {
    const output = [
      'SHA-256 hash: 1111',
      'SHA-1 hash: 4F06F81864D0D24B3C2F4E4E4D4AB6E3E2A5F1C9',
      'keychain: "/Library/Keychains/System.keychain"',
    ].join('\n');

    expect(isFingerprintListed(output, '4F:06:F8:18:64:D0:D2:4B:3C:2F:4E:4E:4D:4A:B6:E3:E2:A5:F1:C9')).toBe(true);
    expect(isFingerprintListed(output, '00:06:F8:18:64:D0:D2:4B:3C:2F:4E:4E:4D:4A:B6:E3:E2:A5:F1:C9')).toBe(false);
  });

  it('reads and compares the names in a certificate', () => {
    expect(parseSubjectAltName('DNS:localhost, DNS:*.app.localhost, IP Address:127.0.0.1, IP Address:0:0:0:0:0:0:0:1'))
      .toEqual(['localhost', '*.app.localhost', '127.0.0.1', '::1']);
    expect(parseSubjectAltName('email:ada@example.com')).toEqual(['ada@example.com']);
    expect(parseSubjectAltName(undefined)).toEqual([]);

    expect(normalizeName('Localhost')).toBe('localhost');
    expect(normalizeName('::1')).toBe('::1');
    expect(sameNames(['localhost', '127.0.0.1', '::1'], ['::1', 'LOCALHOST', '127.0.0.1'])).toBe(true);
    expect(sameNames(['localhost'], ['localhost', '127.0.0.1'])).toBe(false);
  });

  it('names the key file like mkcert', () => {
    expect(defaultKeyFile('~/certs/localhost.pem')).toBe('~/certs/localhost-key.pem');
    expect(defaultKeyFile('/srv/app.crt')).toBe('/srv/app.key');
    expect(defaultKeyFile('/srv/app')).toBe('/srv/app-key.pem');
    expect(expandHome('~/certs/a.pem', '/home/ada')).toBe('/home/ada/certs/a.pem');
    expect(expandHome('/etc/a.pem', '/home/ada')).toBe('/etc/a.pem');
  });

  it('renews certificates close to expiring', () => {
    const now = new Date('2026-01-01T00:00:00Z');
    expect(needsRenewal(new Date('2026-01-15T00:00:00Z'), now)).toBe(true);
    expect(needsRenewal(new Date('2027-01-01T00:00:00Z'), now)).toBe(false);
  });

  it('tells installs apart', () => {
    expect(installKind('/opt/homebrew/Cellar/mkcert/1.4.4/bin/mkcert', false)).toBe('homebrew');
    expect(installKind('/usr/local/bin/mkcert', false)).toBe('release');
    expect(installKind('/usr/bin/mkcert', true)).toBe('pacman');
    expect(installKind('/usr/bin/mkcert', false)).toBe('other');
  });
});
