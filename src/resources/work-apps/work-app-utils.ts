/** How a vendor ships its Linux app: the package format of each distribution family */
export type LinuxPackageFormat = 'deb' | 'pacman' | 'rpm';

/** The package format Codify installs on a distribution family, or null for one the vendor doesn't build for */
export function packageFormatFor(
  family: { arch: boolean; debian: boolean; redhat: boolean },
  supported: LinuxPackageFormat[],
): LinuxPackageFormat | null {
  const format: LinuxPackageFormat | null = family.debian ? 'deb' : (family.redhat ? 'rpm' : (family.arch ? 'pacman' : null));
  return format && supported.includes(format) ? format : null;
}

/** The file name a downloaded package is saved as. apt and dnf read the format from the extension. */
export function packageFileName(name: string, format: LinuxPackageFormat): string {
  return `${name}.${format === 'pacman' ? 'pkg.tar.xz' : format}`;
}

/**
 * The download link in Slack's answer to https://slack.com/api/desktop.latestRelease (the endpoint Homebrew and
 * nixpkgs use to find new releases): { "version": "4.47.69", "download_url": "https://downloads.slack-edge.com/..." }.
 * When the answer has only a version, the link is built the way Slack names its Linux packages.
 */
export function slackDownloadUrl(answer: unknown, format: 'deb' | 'rpm'): string {
  const { download_url: url, version } = (answer ?? {}) as { download_url?: unknown; version?: unknown };
  if (typeof url === 'string' && /^https:\/\/[\w.-]+\.slack-edge\.com\//.test(url) && url.endsWith(`.${format}`)) {
    return url;
  }

  if (typeof version === 'string' && /^\d+(\.\d+)+$/.test(version)) {
    const base = `https://downloads.slack-edge.com/desktop-releases/linux/x64/${version}`;
    return format === 'deb'
      ? `${base}/slack-desktop-${version}-amd64.deb`
      : `${base}/slack-${version}-0.1.el8.x86_64.rpm`;
  }

  throw new Error('Slack\'s release service didn\'t say where the newest Linux package is. Try again in a little while.');
}

/** The newest Zoom package for Linux. Zoom keeps these links on its newest release. */
export function zoomDownloadUrl(format: LinuxPackageFormat): string {
  switch (format) {
    case 'deb': {
      return 'https://zoom.us/client/latest/zoom_amd64.deb';
    }

    case 'rpm': {
      return 'https://zoom.us/client/latest/zoom_x86_64.rpm';
    }

    case 'pacman': {
      return 'https://zoom.us/client/latest/zoom_x86_64.pkg.tar.xz';
    }
  }
}

/**
 * Whether `apt-get update` failed on an apt source, from its output. Vendors' packages sometimes add a repository
 * whose key has expired or moved, and then every later `apt-get update` on the machine stops with an error.
 */
export function aptSourceFailed(output: string, exitedWithError: boolean): boolean {
  return exitedWithError || /^(Err:|E:|W: GPG error)|NO_PUBKEY|EXPKEYSIG|is not signed/m.test(output);
}
