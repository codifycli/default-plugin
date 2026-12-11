import { getPty, PackageManager, SpawnStatus, Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { shellArg, shellArgs } from '../../utils/shell-escape.js';
import { AptPackage, AptRepository, newestPackage, packagesIndexUrl, packageUrl, parsePackagesIndex, verifySha256 } from './apt-index.js';
import { debEntriesToUnpack, emptyParentsToRemove, iconLinks, installedPaths } from './deb-files.js';

/** Debian architecture names: what the vendors' repositories are split by */
export type DebArchitecture = 'amd64' | 'arm64';

/** The machine's architecture, named like Debian does. Other architectures (armhf, i386) are returned as they are. */
export async function debArchitecture(): Promise<string> {
  if (Utils.isDebianBased()) {
    const { data, status } = await getPty().spawnSafe('dpkg --print-architecture');
    if (status === SpawnStatus.SUCCESS && data.trim()) {
      return data.trim();
    }
  }

  return (await Utils.isArmArch()) ? 'arm64' : 'amd64';
}

async function withTempDir<T>(fn: (dir: string) => Promise<T>): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-browser-'));
  try {
    // apt reads local .deb files as its _apt user
    await fs.chmod(dir, 0o755);
    return await fn(dir);
  } finally {
    await fs.rm(dir, { force: true, recursive: true });
  }
}

/** Writes a file owned by root (repository definitions), mode 644 */
export async function writeRootFile(target: string, content: string): Promise<void> {
  await withTempDir(async (dir) => {
    const tmp = path.join(dir, path.basename(target));
    await fs.writeFile(tmp, content, 'utf8');
    await getPty().spawn(`install -D -m 644 ${shellArgs([tmp, target])}`, { requiresRoot: true });
  });
}

/** Removes repository files and keys. Files that belong to a system package (rpm -qf) stay: the package manages them. */
export async function removeRootFiles(paths: string[]): Promise<void> {
  const $ = getPty();
  const existing: string[] = [];
  for (const file of paths) {
    if (!(await exists(file))) continue;

    if (file.startsWith('/etc/yum.repos.d/')) {
      const { status } = await $.spawnSafe(`rpm -qf ${shellArg(file)}`);
      if (status === SpawnStatus.SUCCESS) continue;
    }

    existing.push(file);
  }

  if (existing.length > 0) {
    Utils.log(`Removing ${existing.join(', ')}.`);
    await $.spawn(`rm -f ${shellArgs(existing)}`, { requiresRoot: true });
  }
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.lstat(file);
    return true;
  } catch {
    return false;
  }
}

/** Whether an apt source already points at a host (the user added the vendor's repository themselves) */
export async function aptSourceExists(host: string): Promise<boolean> {
  const { status } = await getPty().spawnSafe(`grep -rqsF ${shellArg(host)} /etc/apt/sources.list /etc/apt/sources.list.d`);
  return status === SpawnStatus.SUCCESS;
}

/** The newest version of a package in a vendor's apt repository, for this machine's architecture */
async function resolveVendorPackage(
  displayName: string,
  repo: AptRepository,
  name: string,
  architecture: string,
  dir: string,
): Promise<AptPackage> {
  const indexFile = path.join(dir, 'Packages');
  try {
    await downloadFile(packagesIndexUrl(repo, architecture), indexFile);
  } catch (error) {
    if (!/HTTP 404/.test((error as Error).message)) throw error;
  }

  const content = await fs.readFile(indexFile, 'utf8').catch(() => '');
  const pkg = newestPackage(parsePackagesIndex(content), name, architecture);
  if (!pkg) {
    throw new Error(`${displayName} isn't available for Linux on ${architecture} computers: ${repo.url} has no ${name} package for it.`);
  }

  return pkg;
}

async function downloadVendorPackage(displayName: string, repo: AptRepository, name: string, architecture: string, dir: string): Promise<{ file: string; pkg: AptPackage }> {
  const pkg = await resolveVendorPackage(displayName, repo, name, architecture, dir);
  const file = path.join(dir, path.posix.basename(pkg.filename));
  await downloadFile(packageUrl(repo, pkg), file);
  await verifySha256(file, pkg.sha256);
  return { file, pkg };
}

/**
 * Installs the newest .deb of a vendor's repository with apt. The package's install script adds the vendor's
 * repository and signing key itself (Chrome, Edge and Vivaldi do), so later updates come with `apt upgrade`.
 * Adding the repository ourselves first would make apt fail on the two entries' different keyrings.
 */
export async function installVendorDeb(displayName: string, repo: AptRepository, name: string): Promise<void> {
  const architecture = await debArchitecture();
  await withTempDir(async (dir) => {
    const { file } = await downloadVendorPackage(displayName, repo, name, architecture, dir);
    // A path (it has a slash) makes apt install the file and the dependencies it lists
    await Utils.installViaPkgMgr(file, undefined, PackageManager.APT);
  });
}

/** Libraries the Chromium based browsers link to, which an Arch install without a desktop may not have */
export const ARCH_BROWSER_DEPENDENCIES = [
  'alsa-lib', 'at-spi2-core', 'cairo', 'ca-certificates', 'dbus', 'expat', 'glib2', 'gtk3', 'libcups', 'libdrm',
  'libx11', 'libxcb', 'libxcomposite', 'libxdamage', 'libxext', 'libxfixes', 'libxkbcommon', 'libxrandr', 'libxss',
  'libxtst', 'mesa', 'nspr', 'nss', 'pango', 'ttf-liberation', 'vulkan-icd-loader', 'xdg-utils',
];

export interface UnpackedDeb {
  displayName: string;
  repo: AptRepository;
  /** The package in the vendor's apt repository (ex: google-chrome-stable) */
  package: string;
  /** Where the .deb puts the browser (ex: /opt/google/chrome) */
  installDir: string;
  /** The icon name of its .desktop file (ex: google-chrome) */
  icon: string;
}

/** The files Codify unpacked for a browser on Arch, one absolute path per line, so destroy can remove them */
export function manifestPath(pkg: string): string {
  return `/var/lib/codify/browsers/${pkg}.files`;
}

/**
 * Arch has no package for this browser outside the AUR, so the vendor's .deb is unpacked the way the AUR package
 * does it: its /opt and /usr files go in place (bsdtar, which pacman itself needs, reads .deb files), and the icons
 * are linked into the hicolor theme. The list of files is kept for destroy.
 */
export async function installDebOnArch(spec: UnpackedDeb): Promise<void> {
  const $ = getPty();
  const architecture = await debArchitecture();
  await Utils.installViaPkgMgr(ARCH_BROWSER_DEPENDENCIES.join(' '), undefined, PackageManager.PACMAN);

  await withTempDir(async (dir) => {
    const { file, pkg } = await downloadVendorPackage(spec.displayName, spec.repo, spec.package, architecture, dir);

    const extracted = path.join(dir, 'deb');
    await fs.mkdir(extracted);
    await $.spawn(`bsdtar -xf ${shellArg(file)} -C ${shellArg(extracted)}`);
    const dataArchive = (await fs.readdir(extracted)).find((f) => f.startsWith('data.tar'));
    if (!dataArchive) {
      throw new Error(`${path.basename(file)} has no data archive: it isn't a valid .deb.`);
    }

    const data = path.join(extracted, dataArchive);
    const listFile = path.join(dir, 'list.txt');
    await $.spawn(`bsdtar -tf ${shellArg(data)} > ${shellArg(listFile)}`);
    const entries = debEntriesToUnpack((await fs.readFile(listFile, 'utf8')).split('\n'));

    const unpackFile = path.join(dir, 'unpack.txt');
    await fs.writeFile(unpackFile, entries.join('\n') + '\n', 'utf8');

    Utils.log(`${spec.displayName} isn't in Arch's official repositories: unpacking its official .deb (${pkg.version}) into ${spec.installDir}. pacman doesn't track it, so system updates don't update it.`);
    await $.spawn(`bsdtar -xpf ${shellArg(data)} -C / -T ${shellArg(unpackFile)}`, { requiresRoot: true });

    const paths = installedPaths(entries);
    const icons = iconLinks(paths, spec.installDir, spec.icon);
    if (icons.length > 0) {
      const commands = icons.map(({ source, target }) =>
        `install -d ${shellArg(path.posix.dirname(target))} && ln -sf ${shellArgs([source, target])}`);
      await $.spawn(commands.join(' && '), { requiresRoot: true });
    }

    await writeRootFile(manifestPath(spec.package), [...paths, ...icons.map((i) => i.target)].join('\n') + '\n');
  });

  await refreshDesktopCaches();
}

/** Whether Codify unpacked this browser (there is a manifest) */
export async function isUnpackedOnArch(spec: Pick<UnpackedDeb, 'package'>): Promise<boolean> {
  return exists(manifestPath(spec.package));
}

export async function removeDebFromArch(spec: UnpackedDeb): Promise<void> {
  const $ = getPty();
  const manifest = manifestPath(spec.package);

  await $.spawn(`xargs -d '\\n' -a ${shellArg(manifest)} rm -f --`, { requiresRoot: true });
  await $.spawn(`rm -rf ${shellArg(spec.installDir)}`, { requiresRoot: true });
  for (const parent of emptyParentsToRemove(spec.installDir)) {
    await $.spawnSafe(`rmdir ${shellArg(parent)}`, { requiresRoot: true });
  }

  await $.spawn(`rm -f ${shellArg(manifest)}`, { requiresRoot: true });
  await refreshDesktopCaches();
}

/** Menus and docks read these caches. Both tools are optional on a minimal system. */
async function refreshDesktopCaches(): Promise<void> {
  const $ = getPty();
  await $.spawnSafe('gtk-update-icon-cache -q -t -f /usr/share/icons/hicolor', { requiresRoot: true });
  await $.spawnSafe('update-desktop-database -q /usr/share/applications', { requiresRoot: true });
}
