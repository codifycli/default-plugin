import { PackageManager, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg, shellArgs } from '../../utils/shell-escape.js';

export const AUR_HELPERS = ['yay', 'paru'] as const;
export type AurHelper = typeof AUR_HELPERS[number];

/** The prebuilt AUR packages of each helper (building yay or paru from source needs Go or Rust). */
export const HELPER_PACKAGES: Record<AurHelper, string[]> = {
  paru: ['paru-bin', 'paru'],
  yay: ['yay-bin', 'yay'],
};

/**
 * Installs AUR packages with a helper. The helper answers its own questions (no diff review, no clean build prompt) and
 * runs sudo itself to install what it built, so the command gets the terminal: sudo may ask for your password there.
 * (No --sudoloop: plugin-core refuses any command that contains "sudo", and the helper asks again if a long build
 * outlasts sudo's timestamp.)
 */
export function helperInstallCommand(helper: AurHelper, packages: string[]): string {
  const flags = helper === 'yay'
    ? ['--answerdiff', 'None', '--answerclean', 'None', '--removemake']
    : ['--skipreview', '--removemake'];

  return `${helper} -S --needed --noconfirm ${flags.join(' ')} ${shellArgs(packages)}`;
}

/** makepkg refuses to run as root, and so do the helpers. */
export function assertNotRoot(): void {
  if (Utils.getUser() === 'root') {
    throw new Error('AUR packages are built with makepkg, which refuses to run as root. Run Codify as your normal user: it asks for sudo when it needs it.');
  }
}

export function assertArch(): void {
  if (!Utils.isArchBased()) {
    throw new Error('The AUR is only for Arch Linux and Arch-based distributions (Manjaro, EndeavourOS, CachyOS).');
  }
}

export async function isHelperInstalled(helper: AurHelper): Promise<boolean> {
  const $ = getPty();
  return (await $.spawnSafe(`which ${helper}`)).status === SpawnStatus.SUCCESS;
}

/**
 * Installs yay or paru the way their READMEs describe, from the prebuilt -bin package: clone it from the AUR, build it
 * with makepkg as you, then install the result with pacman. makepkg needs base-devel and git.
 */
export async function installHelper(helper: AurHelper): Promise<void> {
  assertArch();
  assertNotRoot();

  const $ = getPty();
  const pkg = HELPER_PACKAGES[helper][0];
  Utils.log(`Installing ${helper} (${pkg} from the AUR) to install AUR packages with.`);
  await Utils.installViaPkgMgr('base-devel git', undefined, PackageManager.PACMAN);

  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-aur-'));
  try {
    const buildDir = path.join(tmpDir, pkg);
    await $.spawn(`git clone --depth 1 ${shellArg(`https://aur.archlinux.org/${pkg}.git`)} ${shellArg(buildDir)}`);
    await $.spawn('makepkg --noconfirm --cleanbuild', { cwd: buildDir });

    // The package files makepkg wrote (one, unless the PKGBUILD splits it)
    const { data } = await $.spawn('makepkg --packagelist', { cwd: buildDir });
    const built = [];
    for (const file of data.split('\n').map((l) => l.trim()).filter(Boolean)) {
      if (await fileExists(file)) built.push(file);
    }

    if (built.length === 0) {
      throw new Error(`makepkg didn't produce a package for ${pkg}.`);
    }

    await $.spawn(`pacman -U --noconfirm ${shellArgs(built)}`, { requiresRoot: true });
  } finally {
    await fs.rm(tmpDir, { force: true, recursive: true });
  }
}

export async function uninstallHelper(helper: AurHelper): Promise<void> {
  // makepkg also builds a -debug package next to the -bin one, and installHelper installs every package it wrote
  const packages = [...HELPER_PACKAGES[helper], `${HELPER_PACKAGES[helper][0]}-debug`];
  await Utils.uninstallViaPkgMgr(packages.join(' '), undefined, PackageManager.PACMAN);
}

async function fileExists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}
