import { getPty, PackageManager, Resource, SpawnStatus, Utils } from '@codifycli/plugin-core';
import { StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { shellArg } from '../../utils/shell-escape.js';
import { WindowsFolders, windowsFolders } from '../../utils/windows-paths.js';
import { AptRepository } from './apt-index.js';
import {
  aptSourceExists,
  debArchitecture,
  installDebOnArch,
  installVendorDeb,
  isUnpackedOnArch,
  removeDebFromArch,
  removeRootFiles,
  UnpackedDeb,
  writeRootFile,
} from './linux-install.js';

/** Browsers have no parameters: the resource only installs them */
export type BrowserConfig = StringIndexedObject;

/** How a browser is installed on Debian, Ubuntu and their derivatives */
export type AptInstall =
  /** Download the newest .deb from the vendor's repository and install it. Its install script adds the repository. */
  | { kind: 'vendor-deb'; package: string; repo: AptRepository }
  /** Add the vendor's repository and signing key, then install the package from it */
  | {
    kind: 'repository';
    package: string;
    /** Skip adding the repository when an apt source already points at this host */
    host: string;
    keyUrl: string;
    keyPath: string;
    sourcesPath: string;
    sources: string;
    /** apt pinning, for a repository that has to win over the distribution's package of the same name */
    preferences?: { content: string; path: string };
  };

/** How a browser is installed on Fedora, RHEL, CentOS */
export interface DnfInstall {
  package: string;
  /** The vendor's repository, written to /etc/yum.repos.d. dnf imports its key when it installs. */
  repository?: { content: string; path: string };
}

/** How a browser is installed on Arch and its derivatives */
export type PacmanInstall =
  | { kind: 'package'; package: string }
  /** Not in Arch's official repositories: unpack the vendor's .deb. aurPackages are what a user may have installed instead. */
  | ({ kind: 'vendor-deb'; aurPackages: string[] } & Omit<UnpackedDeb, 'displayName'>);

/** A browser's executable on Windows, under one of the install folders */
export interface WindowsExe {
  root: 'localAppData' | 'programFiles' | 'programFilesX86';
  /** Relative to the root (ex: Google\Chrome\Application\chrome.exe) */
  path: string;
}

export interface WindowsInstall {
  /** The winget package id (ex: Google.Chrome) */
  wingetId: string;
  /** Where the browser's executable can be: installed for every user or for the user. Any of them means installed. */
  exes: WindowsExe[];
  /** Comes with Windows and can't be uninstalled (Microsoft Edge): destroying it fails with an explanation */
  partOfWindows?: boolean;
}

/** The paths where a browser can be installed on Windows */
export function windowsExePaths(install: WindowsInstall, folders: WindowsFolders): string[] {
  return install.exes.map((exe) => path.win32.join(folders[exe.root], exe.path));
}

export interface BrowserDefinition {
  /** ex: Google Chrome */
  name: string;
  macOS: {
    cask: string;
    /** The app bundle's name (ex: Google Chrome.app), looked up in /Applications and ~/Applications */
    app: string;
  };
  linux: {
    /** Commands the browser installs. Any of them on PATH means it is installed. */
    commands: string[];
    /** Debian architecture names the vendor builds Linux packages for */
    architectures: string[];
    apt: AptInstall;
    dnf: DnfInstall;
    pacman: PacmanInstall;
    /** Repository definitions and keys that the browser or Codify added, removed with it */
    repositoryFiles: string[];
  };
  windows: WindowsInstall;
}

/**
 * A web browser: the Homebrew cask on macOS, the vendor's package or repository on Linux, winget on Windows. Each browser only describes
 * where it comes from (BrowserDefinition).
 */
export abstract class BrowserResource extends Resource<BrowserConfig> {
  protected abstract readonly browser: BrowserDefinition;

  async refresh(): Promise<Partial<BrowserConfig> | null> {
    return (await this.isInstalled()) ? {} : null;
  }

  async create(): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr(this.browser.macOS.cask, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
      return;
    }

    if (Utils.isWindows()) {
      await Utils.installViaPkgMgr(this.browser.windows.wingetId, undefined, PackageManager.WINGET);
      return;
    }

    await this.assertArchitecture();
    const { apt, dnf, pacman } = this.browser.linux;

    if (Utils.isDebianBased()) {
      await this.installWithApt(apt);
    } else if (Utils.isRedhatBased()) {
      await this.installWithDnf(dnf);
    } else if (Utils.isArchBased()) {
      await this.installWithPacman(pacman);
    } else {
      throw new Error(`Unsupported Linux distribution. Codify installs ${this.browser.name} on Debian based (Ubuntu, Debian, Mint), Red Hat based (Fedora, RHEL, CentOS) and Arch based (Arch, Manjaro, EndeavourOS) systems.`);
    }
  }

  async destroy(): Promise<void> {
    if (Utils.isMacOS()) {
      await this.destroyOnMacOS();
      return;
    }

    if (Utils.isWindows()) {
      await this.destroyOnWindows();
      return;
    }

    const { apt, dnf, pacman, repositoryFiles } = this.browser.linux;

    if (Utils.isArchBased()) {
      if (pacman.kind === 'package') {
        await Utils.uninstallViaPkgMgr(pacman.package, undefined, PackageManager.PACMAN);
      } else if (await isUnpackedOnArch(pacman)) {
        await removeDebFromArch({ ...pacman, displayName: this.browser.name });
      } else {
        for (const aur of pacman.aurPackages) {
          await Utils.uninstallViaPkgMgr(aur, undefined, PackageManager.PACMAN);
        }
      }
    } else {
      await Utils.uninstallViaPkgMgr(Utils.isRedhatBased() ? dnf.package : apt.package);
      await removeRootFiles([
        ...repositoryFiles,
        ...(apt.kind === 'repository' ? [apt.sourcesPath, apt.keyPath, ...(apt.preferences ? [apt.preferences.path] : [])] : []),
        ...(dnf.repository ? [dnf.repository.path] : []),
      ]);
    }

    const leftover = await this.installedCommand();
    if (leftover) {
      Utils.log(`${this.browser.name} is still installed at ${leftover}: it wasn't installed with the system package manager (a snap or a manual install, for example), so Codify left it. Remove it the way it was installed.`);
    }
  }

  private async isInstalled(): Promise<boolean> {
    if (Utils.isMacOS()) {
      return (await this.macAppPath()) !== undefined;
    }

    if (Utils.isWindows()) {
      return (await this.windowsExePath()) !== undefined;
    }

    return (await this.installedCommand()) !== undefined;
  }

  private async windowsExePath(): Promise<string | undefined> {
    for (const exe of windowsExePaths(this.browser.windows, windowsFolders())) {
      try {
        await fs.access(exe);
        return exe;
      } catch {
        // Not installed there
      }
    }

    return undefined;
  }

  private async destroyOnWindows(): Promise<void> {
    if (this.browser.windows.partOfWindows) {
      // Leaving it would fail the check after the destroy with a less helpful message
      throw new Error(`${this.browser.name} is part of Windows and can't be uninstalled. Remove it from your config instead.`);
    }

    await Utils.uninstallViaPkgMgr(this.browser.windows.wingetId, undefined, PackageManager.WINGET);
    const leftover = await this.waitForWindowsUninstall();
    if (leftover) {
      Utils.log(`${this.browser.name} is still installed at ${leftover}: winget couldn't remove it, so remove it from Settings, Apps.`);
    }
  }

  /**
   * Some uninstallers (Firefox's helper.exe) return to winget before they have removed the browser: give them a minute.
   * Returns the executable that is still there after that
   */
  private async waitForWindowsUninstall(timeoutMs = 60_000): Promise<string | undefined> {
    const deadline = Date.now() + timeoutMs;
    let leftover = await this.windowsExePath();
    while (leftover && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 2000));
      leftover = await this.windowsExePath();
    }

    return leftover;
  }

  private macAppPaths(): string[] {
    return [
      path.join('/Applications', this.browser.macOS.app),
      path.join(os.homedir(), 'Applications', this.browser.macOS.app),
    ];
  }

  private async macAppPath(): Promise<string | undefined> {
    for (const app of this.macAppPaths()) {
      try {
        await fs.access(app);
        return app;
      } catch {
        // Not in this folder
      }
    }

    return undefined;
  }

  /** Where the first of the browser's commands is on PATH, if any */
  private async installedCommand(): Promise<string | undefined> {
    const $ = getPty();
    for (const command of this.browser.linux.commands) {
      const { data, status } = await $.spawnSafe(`command -v ${shellArg(command)}`, { interactive: true });
      if (status === SpawnStatus.SUCCESS && data.trim()) {
        return data.trim().split('\n').at(-1);
      }
    }

    return undefined;
  }

  private async assertArchitecture(): Promise<void> {
    const architecture = await debArchitecture();
    const supported = this.browser.linux.architectures;
    if (!supported.includes(architecture)) {
      throw new Error(`${this.browser.name} isn't made for Linux on ${architecture} computers (only ${supported.join(' and ')}).`);
    }
  }

  private async installWithApt(apt: AptInstall): Promise<void> {
    if (apt.kind === 'vendor-deb') {
      await installVendorDeb(this.browser.name, apt.repo, apt.package);
      return;
    }

    if (await aptSourceExists(apt.host)) {
      Utils.log(`Using the ${apt.host} apt repository that is already set up.`);
    } else {
      Utils.log(`Adding the ${this.browser.name} apt repository: ${apt.sourcesPath} and its signing key ${apt.keyPath}.`);
      await downloadFile(apt.keyUrl, apt.keyPath, { requiresRoot: true });
      await writeRootFile(apt.sourcesPath, apt.sources);
    }

    if (apt.preferences) {
      Utils.log(`Preferring the ${apt.host} packages over the distribution's: ${apt.preferences.path}.`);
      await writeRootFile(apt.preferences.path, apt.preferences.content);
    }

    await Utils.installViaPkgMgr(apt.package, undefined, PackageManager.APT);
  }

  private async installWithDnf(dnf: DnfInstall): Promise<void> {
    if (dnf.repository) {
      Utils.log(`Adding the ${this.browser.name} repository: ${dnf.repository.path}.`);
      await writeRootFile(dnf.repository.path, dnf.repository.content);
    }

    await Utils.installViaPkgMgr(dnf.package);
  }

  private async installWithPacman(pacman: PacmanInstall): Promise<void> {
    if (pacman.kind === 'package') {
      await Utils.installViaPkgMgr(pacman.package, undefined, PackageManager.PACMAN);
      return;
    }

    await installDebOnArch({ ...pacman, displayName: this.browser.name });
  }

  private async destroyOnMacOS(): Promise<void> {
    const removed = await Utils.uninstallViaPkgMgr(this.browser.macOS.cask, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW)
      .catch(() => false);
    if (removed) {
      return;
    }

    // Installed by dragging the app from the vendor's .dmg
    const app = await this.macAppPath();
    if (app) {
      Utils.log(`${this.browser.name} wasn't installed with Homebrew: removing ${app}. Your profiles and bookmarks stay.`);
      await fs.rm(app, { force: true, recursive: true });
    }
  }
}
