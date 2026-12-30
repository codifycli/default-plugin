import { getPty, PackageManager, SpawnStatus, Utils } from '@codifycli/plugin-core';

import { shellArg, shellArgs } from '../../utils/shell-escape.js';

/** The system package manager the C/C++ resources install compilers and build tools with. */
export type SystemPackageManager = 'apt' | 'brew' | 'dnf' | 'pacman' | 'yum';

/** Homebrew on macOS, otherwise the first of apt, dnf, yum and pacman that is on PATH. */
export async function detectSystemPackageManager(): Promise<SystemPackageManager> {
  if (Utils.isMacOS()) {
    return 'brew';
  }

  const $ = getPty();
  for (const pm of ['apt', 'dnf', 'yum', 'pacman'] as const) {
    const { status } = await $.spawnSafe(`command -v ${pm}`);
    if (status === SpawnStatus.SUCCESS) {
      return pm;
    }
  }

  throw new Error('No supported package manager was found. The C and C++ resources install with apt, dnf, yum or pacman on Linux.');
}

/** Whether every package is installed, asking the package database (not PATH). */
export async function arePackagesInstalled(pm: SystemPackageManager, packages: string[]): Promise<boolean> {
  const $ = getPty();
  for (const pkg of packages) {
    const { status, data } = await $.spawnSafe(installedCheckCommand(pm, pkg));
    if (status !== SpawnStatus.SUCCESS) {
      return false;
    }

    if (pm === 'apt' && !isDpkgInstalled(data)) {
      return false;
    }
  }

  return true;
}

export function installedCheckCommand(pm: SystemPackageManager, pkg: string): string {
  switch (pm) {
    case 'brew': {
      return `brew list --formula --versions ${shellArg(pkg)}`;
    }

    case 'apt': {
      return "dpkg-query -W -f='${db:Status-Abbrev}' " + shellArg(pkg);
    }

    case 'dnf':
    case 'yum': {
      return `rpm -q ${shellArg(pkg)}`;
    }

    case 'pacman': {
      return `pacman -Q ${shellArg(pkg)}`;
    }
  }
}

/** dpkg-query prints "ii " for an installed package and "un " / "rc " for removed ones. */
export function isDpkgInstalled(output: string): boolean {
  return output.trim().startsWith('ii');
}

/** Lists the names of the installed packages: brew formulae, dpkg, rpm or pacman packages. */
export async function listInstalledPackages(pm: SystemPackageManager): Promise<string[]> {
  const $ = getPty();
  const command = {
    apt: "dpkg-query -W -f='${binary:Package} ${db:Status-Abbrev}\\n'",
    brew: 'brew list --formula -1',
    dnf: "rpm -qa --qf '%{NAME}\\n'",
    pacman: 'pacman -Qq',
    yum: "rpm -qa --qf '%{NAME}\\n'",
  }[pm];

  const { status, data } = await $.spawnSafe(command);
  if (status !== SpawnStatus.SUCCESS) {
    return [];
  }

  return parseInstalledPackages(pm, data);
}

export function parseInstalledPackages(pm: SystemPackageManager, output: string): string[] {
  const lines = output.split('\n').map((l) => l.trim()).filter(Boolean);
  if (pm !== 'apt') {
    return lines;
  }

  // "g++-13:amd64 ii " -> "g++-13"
  return lines
    .map((line) => line.split(/\s+/))
    .filter(([, status]) => status === 'ii')
    .map(([name]) => name.split(':')[0]);
}

/**
 * The packages pacman's repositories don't have (`pacman -Si` fails for them). Arch only packages the current GCC and
 * a few LLVM releases, so a version can be missing there. Other package managers say so when they install.
 */
export async function missingFromRepositories(pm: SystemPackageManager, packages: string[]): Promise<string[]> {
  if (pm !== 'pacman') {
    return [];
  }

  const $ = getPty();
  const missing = [];
  for (const pkg of packages) {
    const { status } = await $.spawnSafe(`pacman -Si ${shellArg(pkg)}`);
    if (status !== SpawnStatus.SUCCESS) {
      missing.push(pkg);
    }
  }

  return missing;
}

export async function installPackages(pm: SystemPackageManager, packages: string[]): Promise<void> {
  if (packages.length === 0) {
    return;
  }

  await Utils.installViaPkgMgr(shellArgs(packages), undefined, toPackageManager(pm));
}

export async function uninstallPackages(pm: SystemPackageManager, packages: string[]): Promise<void> {
  if (packages.length === 0) {
    return;
  }

  // plugin-core checks pacman's packages with `pacman -Qq` and compares the names it prints with the ones it was given,
  // so quoted names never match and nothing is removed. The names here are Codify's own package names.
  const names = pm === 'pacman' ? plainPackageNames(packages).join(' ') : shellArgs(packages);
  const removed = await Utils.uninstallViaPkgMgr(names, undefined, toPackageManager(pm));
  if (!removed) {
    throw new Error(`Unable to uninstall ${packages.join(', ')} with ${pm}.`);
  }
}

/** Package names passed to the package manager unquoted: only the characters package names use. */
export function plainPackageNames(packages: string[]): string[] {
  for (const pkg of packages) {
    if (!/^[\w@.+-]+$/.test(pkg)) {
      throw new Error(`Invalid package name: ${pkg}`);
    }
  }

  return packages;
}

function toPackageManager(pm: SystemPackageManager): PackageManager {
  return {
    apt: PackageManager.APT,
    brew: PackageManager.BREW,
    dnf: PackageManager.DNF,
    pacman: PackageManager.PACMAN,
    yum: PackageManager.YUM,
  }[pm];
}
