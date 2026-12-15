import os from 'node:os';
import path from 'node:path';

/** Where mkcert keeps its CA (rootCA.pem and rootCA-key.pem): $CAROOT, else the user's data folder */
export function caRootDir(platform: string = process.platform, env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  if (env.CAROOT?.trim()) {
    return env.CAROOT.trim();
  }

  if (platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'mkcert');
  }

  return path.join(env.XDG_DATA_HOME?.trim() || path.join(home, '.local', 'share'), 'mkcert');
}

/** mkcert's Linux binary for this CPU, from the download link in its README */
export function linuxDownloadUrl(arch: string = process.arch): string {
  const goArch = { arm: 'arm', arm64: 'arm64', x64: 'amd64' }[arch];
  if (!goArch) {
    throw new Error(`mkcert has no Linux release for this CPU (${arch}).`);
  }

  return `https://dl.filippo.io/mkcert/latest?for=linux/${goArch}`;
}

/**
 * The files mkcert -install writes into the Linux system trust store, one per distribution family (Debian, Red Hat,
 * Arch, openSUSE). The name holds the CA's serial number in decimal: mkcert_development_CA_<serial>.
 */
export function linuxTrustFiles(serialHex: string): string[] {
  const name = `mkcert_development_CA_${BigInt(`0x${serialHex}`).toString()}`;
  return [
    `/usr/local/share/ca-certificates/${name}.crt`,
    `/etc/pki/ca-trust/source/anchors/${name}.pem`,
    `/etc/ca-certificates/trust-source/anchors/${name}.crt`,
    `/usr/share/pki/trust/anchors/${name}.pem`,
  ];
}

/** Whether `security find-certificate -a -Z` lists a certificate with this SHA-1 fingerprint (Node's AB:CD:... form) */
export function isFingerprintListed(securityOutput: string, fingerprint: string): boolean {
  const hash = fingerprint.replaceAll(':', '').toUpperCase();
  return securityOutput.split('\n').some((line) => line.trim().toUpperCase() === `SHA-1 HASH: ${hash}`);
}

/** A name as mkcert puts it in a certificate, so names compare whatever way they were written (::1, Localhost) */
export function normalizeName(name: string): string {
  const value = name.trim().toLowerCase();
  if (value.includes(':') && !value.includes('@')) {
    try {
      return new URL(`http://[${value}]/`).hostname.slice(1, -1);
    } catch {
      return value;
    }
  }

  return value;
}

/**
 * The names in Node's X509Certificate.subjectAltName:
 * `DNS:localhost, DNS:*.app.localhost, IP Address:127.0.0.1, IP Address:0:0:0:0:0:0:0:1, email:ada@example.com`
 */
export function parseSubjectAltName(subjectAltName: string | undefined): string[] {
  if (!subjectAltName) {
    return [];
  }

  return subjectAltName.split(/,\s*/).flatMap((entry) => {
    const match = entry.match(/^(DNS|IP Address|email|URI):(.+)$/);
    return match ? [normalizeName(match[2])] : [];
  });
}

/** The same names, in any order */
export function sameNames(a: string[], b: string[]): boolean {
  const left = new Set(a.map((n) => normalizeName(n)));
  const right = new Set(b.map((n) => normalizeName(n)));
  return left.size === right.size && [...left].every((n) => right.has(n));
}

/** The key file next to a certificate when none is given: localhost.pem => localhost-key.pem (mkcert's naming) */
export function defaultKeyFile(certFile: string): string {
  if (certFile.endsWith('.pem')) {
    return `${certFile.slice(0, -'.pem'.length)}-key.pem`;
  }

  if (/\.(crt|cer)$/.test(certFile)) {
    return `${certFile.slice(0, -4)}.key`;
  }

  return `${certFile}-key.pem`;
}

export function expandHome(file: string, home = os.homedir()): string {
  if (file === '~') {
    return home;
  }

  return file.startsWith('~/') ? path.join(home, file.slice(2)) : file;
}

/** Certificates within this many days of expiring are made again */
export const RENEW_DAYS = 30;

export function needsRenewal(validTo: Date, now: Date = new Date()): boolean {
  return validTo.getTime() - now.getTime() < RENEW_DAYS * 24 * 60 * 60 * 1000;
}

export type InstallKind = 'homebrew' | 'other' | 'pacman' | 'release';

export const RELEASE_BINARY = '/usr/local/bin/mkcert';

/** Where the mkcert binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string, isArch: boolean): InstallKind {
  if (realPath.includes('/Cellar/') || realPath.includes('/homebrew/') || realPath.includes('/linuxbrew/')) {
    return 'homebrew';
  }

  if (realPath === RELEASE_BINARY) {
    return 'release';
  }

  if (isArch && realPath === '/usr/bin/mkcert') {
    return 'pacman';
  }

  return 'other';
}
