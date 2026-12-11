/**
 * How Syncthing is installed on dnf based distributions. Pure helpers, unit tested in syncthing-linux.test.ts.
 *
 * - Fedora ships Syncthing in its own repositories.
 * - RHEL 10 and its rebuilds (Rocky, Alma, CentOS Stream) get it from EPEL.
 * - EPEL 8 and 9 no longer have it, so those get the official release binary from Syncthing's CDN.
 */

export type RpmInstallMethod = 'binary' | 'epel' | 'package';

/** The first RHEL release whose EPEL has a syncthing package */
export const FIRST_EPEL_RELEASE_WITH_SYNCTHING = 10;

/** Where the release binary and its systemd user unit are installed */
export const BINARY_PATH = '/usr/local/bin/syncthing';
export const USER_UNIT_PATH = '/etc/systemd/user/syncthing.service';

/** Syncthing's release feed (the one its built-in updater reads) and the EPEL release package */
export const RELEASES_URL = 'https://upgrades.syncthing.net/meta.json';
export const epelReleaseUrl = (major: number) => `https://dl.fedoraproject.org/pub/epel/epel-release-latest-${major}.noarch.rpm`;

/**
 * The output of `rpm -E %rhel`: the major version on RHEL and its rebuilds ("9"), the macro left as is ("%rhel") on
 * Fedora and other distributions.
 */
export function parseRhelMajor(output: string): number | undefined {
  const match = /^\s*(\d+)\s*$/.exec(output);
  return match ? Number(match[1]) : undefined;
}

export function rpmInstallMethod(options: { packageAvailable: boolean; rhelMajor?: number }): RpmInstallMethod {
  if (options.packageAvailable) {
    return 'package';
  }

  if (options.rhelMajor !== undefined && options.rhelMajor >= FIRST_EPEL_RELEASE_WITH_SYNCTHING) {
    return 'epel';
  }

  return 'binary';
}

interface ReleaseFeedEntry {
  assets: Array<{ name: string; url: string }>;
  prerelease?: boolean;
  tag_name: string;
}

export interface LinuxRelease {
  checksumsUrl: string;
  name: string;
  url: string;
  version: string;
}

/** The newest stable release of Syncthing for Linux on this architecture, from the release feed */
export function findLinuxRelease(feed: unknown, arch: 'amd64' | 'arm64'): LinuxRelease {
  if (!Array.isArray(feed)) {
    throw new TypeError('Unexpected response from Syncthing\'s release feed');
  }

  const release = (feed as ReleaseFeedEntry[]).find((r) => !r.prerelease && Array.isArray(r.assets));
  if (!release) {
    throw new Error('Syncthing\'s release feed has no stable release');
  }

  const name = `syncthing-linux-${arch}-${release.tag_name}.tar.gz`;
  const asset = release.assets.find((a) => a.name === name);
  const checksums = release.assets.find((a) => a.name === 'sha256sum.txt.asc');
  if (!asset || !checksums) {
    throw new Error(`Syncthing ${release.tag_name} has no ${name} download`);
  }

  return { checksumsUrl: checksums.url, name, url: asset.url, version: release.tag_name };
}

/** The SHA-256 of `fileName` in a sha256sum.txt(.asc) file */
export function findChecksum(checksums: string, fileName: string): string {
  for (const line of checksums.split('\n')) {
    const match = /^([\da-f]{64})\s+\*?(\S+)\s*$/i.exec(line.trim());
    if (match && match[2] === fileName) {
      return match[1].toLowerCase();
    }
  }

  throw new Error(`No checksum for ${fileName}`);
}

/** The systemd user unit from the release archive, pointed at where the binary is installed */
export function userUnitForBinary(unit: string, binaryPath: string): string {
  if (!/^ExecStart=\/usr\/bin\/syncthing\b/m.test(unit)) {
    throw new Error('Unexpected syncthing.service in the release archive');
  }

  return unit.replaceAll(/^ExecStart=\/usr\/bin\/syncthing\b/gm, `ExecStart=${binaryPath}`);
}
