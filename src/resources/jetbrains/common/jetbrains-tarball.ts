import { FileUtils, Utils, getPty } from '@codifycli/plugin-core';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg, shellArgs } from '../../../utils/shell-escape.js';

/** What the tarball install needs to know about an IDE. */
export interface JetBrainsTarballProduct {
  /** Product code of JetBrains' release API (IIU, PCP, CL, GO, WS...). */
  productCode: string;
  /** Shown in the launcher, e.g. 'CLion'. */
  displayName: string;
  /** The launcher script in the tarball's bin directory, without .sh: 'idea', 'pycharm', 'clion'... */
  launcher: string;
  /** The command linked into /usr/local/bin, the same name the snap uses ('clion', 'intellij-idea-community'). */
  linuxCommand: string;
  /** Names the install directory (/opt/jetbrains/<installName>) and the launcher entry. */
  installName: string;
}

export interface JetBrainsDownload {
  checksumUrl?: string;
  url: string;
  version: string;
}

const RELEASES_URL = (code: string) => `https://data.services.jetbrains.com/products/releases?code=${encodeURIComponent(code)}&latest=true&type=release`;
const BIN_DIR = '/usr/local/bin';

export function tarballInstallDir(product: Pick<JetBrainsTarballProduct, 'installName'>): string {
  return `/opt/jetbrains/${product.installName}`;
}

function desktopFile(product: Pick<JetBrainsTarballProduct, 'installName'>): string {
  return path.join(os.homedir(), '.local/share/applications', `jetbrains-${product.installName}.desktop`);
}

/** The Linux tarball of the latest release in JetBrains' release API response. */
export function pickLinuxDownload(releases: unknown, code: string, arm: boolean): JetBrainsDownload {
  const release = (releases as Record<string, Array<{ downloads?: Record<string, { checksumLink?: string; link?: string }>; version?: string }>>)?.[code]?.[0];
  const download = release?.downloads?.[arm ? 'linuxARM64' : 'linux'];
  if (!release?.version || !download?.link) {
    throw new Error(`JetBrains has no Linux ${arm ? 'ARM64 ' : ''}download for ${code}.`);
  }

  return { checksumUrl: download.checksumLink, url: download.link, version: release.version };
}

/** The SHA-256 in a JetBrains .sha256 file ("<hash> *<file name>"). */
export function parseSha256File(contents: string): string | undefined {
  return contents.trim().match(/^([\da-f]{64})\b/i)?.[1]?.toLowerCase();
}

export function desktopEntry(product: JetBrainsTarballProduct): string {
  const dir = tarballInstallDir(product);
  return [
    '[Desktop Entry]',
    `Name=${product.displayName}`,
    `Exec=${dir}/bin/${product.launcher}.sh %f`,
    `Icon=${dir}/bin/${product.launcher}.svg`,
    'Type=Application',
    'Categories=Development;IDE;',
    'Terminal=false',
    `StartupWMClass=jetbrains-${product.launcher}`,
    '',
  ].join('\n');
}

export async function isTarballInstalled(product: Pick<JetBrainsTarballProduct, 'installName'>): Promise<boolean> {
  return FileUtils.dirExists(tarballInstallDir(product));
}

/**
 * Installs an IDE from JetBrains' Linux tarball, for distributions where snap isn't available from the official
 * repositories (Arch): unpacked into /opt/jetbrains/<name>, the launcher linked into /usr/local/bin and a launcher
 * entry added. The checksum JetBrains publishes is verified first.
 */
export async function installTarball(product: JetBrainsTarballProduct): Promise<void> {
  const $ = getPty();
  const arm = await Utils.isArmArch();

  const response = await fetch(RELEASES_URL(product.productCode));
  if (!response.ok) {
    throw new Error(`Unable to look up the latest ${product.displayName} release: ${response.status} ${response.statusText}`);
  }

  const download = pickLinuxDownload(await response.json(), product.productCode, arm);
  const dir = tarballInstallDir(product);
  Utils.log(`Installing ${product.displayName} ${download.version} from JetBrains' tarball into ${dir}.`);

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-jetbrains-'));
  try {
    const tarball = path.join(tmpDir, 'ide.tar.gz');
    await FileUtils.downloadFile(download.url, tarball);

    if (download.checksumUrl) {
      const checksum = await fetch(download.checksumUrl);
      const expected = checksum.ok ? parseSha256File(await checksum.text()) : undefined;
      const actual = createHash('sha256').update(await fs.readFile(tarball)).digest('hex');
      if (expected && expected !== actual) {
        throw new Error(`Checksum mismatch for ${download.url}: expected ${expected}, got ${actual}`);
      }
    }

    await $.spawn(`rm -rf ${shellArg(dir)} && mkdir -p ${shellArg(dir)}`, { requiresRoot: true });
    // The tarball holds one directory named after the IDE and its version
    await $.spawn(`tar -xzf ${shellArgs([tarball, '-C', dir])} --strip-components=1`, { requiresRoot: true });
    await $.spawn(`mkdir -p ${BIN_DIR} && ln -sf ${shellArgs([`${dir}/bin/${product.launcher}.sh`, `${BIN_DIR}/${product.linuxCommand}`])}`, { requiresRoot: true });
  } finally {
    await fs.rm(tmpDir, { force: true, recursive: true });
  }

  await fs.mkdir(path.dirname(desktopFile(product)), { recursive: true });
  await fs.writeFile(desktopFile(product), desktopEntry(product));
}

export async function uninstallTarball(product: JetBrainsTarballProduct): Promise<void> {
  const $ = getPty();
  await $.spawn(`rm -rf ${shellArgs([tarballInstallDir(product), `${BIN_DIR}/${product.linuxCommand}`])}`, { requiresRoot: true });
  await fs.rm(desktopFile(product), { force: true });
}
