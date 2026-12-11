import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';

/** An apt repository: `deb <url> <suite> <component>` */
export interface AptRepository {
  /** ex: https://dl.google.com/linux/chrome/deb */
  url: string;
  suite: string;
  component: string;
}

export interface AptPackage {
  name: string;
  version: string;
  architecture: string;
  /** Path of the .deb, relative to the repository's url */
  filename: string;
  sha256?: string;
}

/** The URL of the `Packages` index of a repository for one architecture (amd64, arm64) */
export function packagesIndexUrl(repo: AptRepository, architecture: string): string {
  return `${repo.url.replace(/\/+$/, '')}/dists/${repo.suite}/${repo.component}/binary-${architecture}/Packages`;
}

/** The URL of a package's .deb */
export function packageUrl(repo: AptRepository, pkg: AptPackage): string {
  return `${repo.url.replace(/\/+$/, '')}/${pkg.filename.replace(/^\/+/, '')}`;
}

/** Parses an apt `Packages` index: stanzas of `Field: value` lines separated by blank lines */
export function parsePackagesIndex(content: string): AptPackage[] {
  const packages: AptPackage[] = [];

  for (const stanza of content.split(/\r?\n\s*\r?\n/)) {
    const fields = new Map<string, string>();
    let last: string | undefined;

    for (const line of stanza.split(/\r?\n/)) {
      if (/^\s/.test(line)) {
        // Continuation of a multi-line field (Description). Not needed here.
        if (last) fields.set(last, `${fields.get(last)}\n${line.trim()}`);
        continue;
      }

      const colon = line.indexOf(':');
      if (colon === -1) continue;
      last = line.slice(0, colon).trim();
      fields.set(last, line.slice(colon + 1).trim());
    }

    const name = fields.get('Package');
    const version = fields.get('Version');
    const filename = fields.get('Filename');
    if (name && version && filename) {
      packages.push({
        architecture: fields.get('Architecture') ?? '',
        filename,
        name,
        sha256: fields.get('SHA256'),
        version,
      });
    }
  }

  return packages;
}

/** The newest version of a package for an architecture (or `all`). Undefined when the index has none. */
export function newestPackage(packages: AptPackage[], name: string, architecture: string): AptPackage | undefined {
  return packages
    .filter((p) => p.name === name && (p.architecture === architecture || p.architecture === 'all'))
    .sort((a, b) => compareDebianVersions(b.version, a.version))[0];
}

/**
 * Compares two Debian package versions (`[epoch:]upstream[-revision]`) like dpkg does: negative when a is older,
 * positive when it is newer, 0 when they are equal. `~` sorts before everything, even the end of the string
 * (1.0~beta1 < 1.0).
 */
export function compareDebianVersions(a: string, b: string): number {
  const va = splitVersion(a);
  const vb = splitVersion(b);

  if (va.epoch !== vb.epoch) {
    return va.epoch - vb.epoch;
  }

  return compareFragment(va.upstream, vb.upstream) || compareFragment(va.revision, vb.revision);
}

function splitVersion(version: string): { epoch: number; revision: string; upstream: string } {
  let rest = version.trim();
  let epoch = 0;

  const colon = rest.indexOf(':');
  if (colon !== -1) {
    epoch = Number.parseInt(rest.slice(0, colon), 10) || 0;
    rest = rest.slice(colon + 1);
  }

  const dash = rest.lastIndexOf('-');
  return dash === -1
    ? { epoch, revision: '', upstream: rest }
    : { epoch, revision: rest.slice(dash + 1), upstream: rest.slice(0, dash) };
}

const isDigit = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9';

/** dpkg's order of the non-digit characters: ~ first, then the end of the string, letters, everything else */
function order(c: string | undefined): number {
  if (c === undefined || isDigit(c)) return 0;
  if (c === '~') return -1;
  if (/[A-Za-z]/.test(c)) return c.charCodeAt(0);
  return c.charCodeAt(0) + 256;
}

/** dpkg's verrevcmp */
function compareFragment(a: string, b: string): number {
  let i = 0;
  let j = 0;

  while (i < a.length || j < b.length) {
    while ((i < a.length && !isDigit(a[i])) || (j < b.length && !isDigit(b[j]))) {
      const diff = order(a[i]) - order(b[j]);
      if (diff !== 0) return diff;
      i++;
      j++;
    }

    while (a[i] === '0') i++;
    while (b[j] === '0') j++;

    let firstDiff = 0;
    while (isDigit(a[i]) && isDigit(b[j])) {
      if (firstDiff === 0) firstDiff = a.charCodeAt(i) - b.charCodeAt(j);
      i++;
      j++;
    }

    if (isDigit(a[i])) return 1;
    if (isDigit(b[j])) return -1;
    if (firstDiff !== 0) return firstDiff;
  }

  return 0;
}

/** Throws when the file's SHA-256 isn't the one the index lists */
export async function verifySha256(file: string, expected: string | undefined): Promise<void> {
  if (!expected) {
    return;
  }

  const hash = createHash('sha256');
  for await (const chunk of createReadStream(file)) {
    hash.update(chunk as Buffer);
  }

  const actual = hash.digest('hex');
  if (actual.toLowerCase() !== expected.toLowerCase()) {
    throw new Error(`The download of ${file} is corrupt: its SHA-256 is ${actual}, the repository lists ${expected}. Apply again to retry.`);
  }
}
