import { getPty, PackageManager, Resource, SpawnStatus, Utils } from '@codifycli/plugin-core';
import { StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { downloadFile } from '../../utils/download.js';
import { shellArg } from '../../utils/shell-escape.js';
import { removeRootFiles } from '../browsers/linux-install.js';
import { aptSourceFailed, LinuxPackageFormat, packageFileName, packageFormatFor } from './work-app-utils.js';

/** These apps have no parameters: the resource only installs them */
export type WorkAppConfig = StringIndexedObject;

export interface WorkAppDefinition {
  /** ex: Slack */
  name: string;
  macOS: {
    cask: string;
    /** The app bundle's name (ex: Slack.app), looked up in /Applications and ~/Applications */
    app: string;
  };
  linux: {
    /** Commands the package puts on PATH. Any of them means the app is installed. */
    commands: string[];
    /** The packages the vendor builds, and the name each one installs as */
    packages: Partial<Record<LinuxPackageFormat, string>>;
    /** Packages the distribution's own repositories have (ex: Arch's extra), installed by name instead of downloaded */
    repositoryPackages?: Partial<Record<LinuxPackageFormat, string>>;
    /** The newest package's download link for a format */
    downloadUrl(format: LinuxPackageFormat): Promise<string>;
    /** Why a distribution family without a package isn't supported, and what to do instead */
    unsupportedMessage: string;
    /** apt sources the package adds itself, removed with it */
    aptSources: string[];
  };
}

/**
 * A desktop app for work (chat, video calls) that the vendor ships as a Homebrew cask and as Linux packages from
 * their own website: the newest package is downloaded and installed with the distribution's package manager, so it
 * pulls in the libraries it needs.
 */
export abstract class WorkAppResource<T extends StringIndexedObject = WorkAppConfig> extends Resource<T> {
  protected abstract readonly app: WorkAppDefinition;

  async refresh(): Promise<Partial<T> | null> {
    if (Utils.isMacOS()) {
      return (await this.macAppPath()) ? {} as Partial<T> : null;
    }

    return (await this.installedCommand()) ? {} as Partial<T> : null;
  }

  async create(): Promise<void> {
    if (Utils.isMacOS()) {
      await Utils.installViaPkgMgr(this.app.macOS.cask, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW);
      return;
    }

    const format = this.linuxFormat();
    const repositoryPackage = this.app.linux.repositoryPackages?.[format];
    if (repositoryPackage) {
      await Utils.installViaPkgMgr(repositoryPackage);
      return;
    }

    if (os.arch() !== 'x64') {
      throw new Error(`${this.app.name} only makes its Linux app for x86_64 (Intel and AMD) computers, and this one is ${os.arch()}.`);
    }

    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-app-'));
    try {
      // apt reads local .deb files as its _apt user
      await fs.chmod(dir, 0o755);
      const file = path.join(dir, packageFileName(this.app.linux.packages[format]!, format));
      await downloadFile(await this.app.linux.downloadUrl(format), file);
      await fs.chmod(file, 0o644);

      if (format === 'pacman') {
        // A package file from the vendor, which pacman -S can't read
        await getPty().spawn(`pacman -U --needed --noconfirm ${shellArg(file)}`, { requiresRoot: true });
      } else {
        // A path (it has a slash) makes apt and dnf install the file and the dependencies it lists
        await Utils.installViaPkgMgr(file, undefined, format === 'deb' ? PackageManager.APT : undefined);
      }
    } finally {
      await fs.rm(dir, { force: true, recursive: true });
    }

    if (format === 'deb') {
      await this.checkAptSources();
    }
  }

  async destroy(): Promise<void> {
    if (Utils.isMacOS()) {
      await this.destroyOnMacOS();
      return;
    }

    const format = this.linuxFormat();
    const pkg = this.app.linux.repositoryPackages?.[format] ?? this.app.linux.packages[format]!;
    if (await this.isPackageInstalled(format, pkg)) {
      await Utils.uninstallViaPkgMgr(pkg, undefined, format === 'deb'
        ? PackageManager.APT
        : (format === 'pacman' ? PackageManager.PACMAN : undefined));
    }

    if (format === 'deb') {
      await removeRootFiles(this.app.linux.aptSources);
    }

    const leftover = await this.installedCommand();
    if (leftover) {
      Utils.log(`${this.app.name} is still installed at ${leftover}: it wasn't installed from the ${format === 'pacman' ? 'Arch' : format} package (a snap, a Flatpak or the AUR, for example), so Codify left it. Remove it the way it was installed.`);
    }
  }

  private linuxFormat(): LinuxPackageFormat {
    const format = packageFormatFor(
      { arch: Utils.isArchBased(), debian: Utils.isDebianBased(), redhat: Utils.isRedhatBased() },
      [...Object.keys(this.app.linux.packages), ...Object.keys(this.app.linux.repositoryPackages ?? {})] as LinuxPackageFormat[],
    );
    if (!format) {
      throw new Error(this.app.linux.unsupportedMessage);
    }

    return format;
  }

  private async isPackageInstalled(format: LinuxPackageFormat, pkg: string): Promise<boolean> {
    const command = format === 'deb'
      ? `dpkg-query -W -f='\${Status}' ${shellArg(pkg)} | grep -q 'install ok installed'`
      : (format === 'rpm' ? `rpm -q ${shellArg(pkg)}` : `pacman -Q ${shellArg(pkg)}`);
    return (await getPty().spawnSafe(command)).status === SpawnStatus.SUCCESS;
  }

  /**
   * The vendor's package may add its own apt repository for updates. When that repository can't be read (an expired
   * or missing key), every later apt-get update on the machine fails, so it is taken out again.
   */
  private async checkAptSources(): Promise<void> {
    const $ = getPty();
    for (const source of this.app.linux.aptSources) {
      try {
        await fs.access(source);
      } catch {
        continue;
      }

      const { data, status } = await $.spawnSafe(
        `apt-get update -o Dir::Etc::sourcelist=${shellArg(source)} -o Dir::Etc::sourceparts=- -o APT::Get::List-Cleanup=0`,
        { requiresRoot: true },
      );
      if (aptSourceFailed(data, status !== SpawnStatus.SUCCESS)) {
        Utils.log(`Removing ${source}, the update repository ${this.app.name}'s package added: apt can't read it, and it would make every apt-get update fail. Apply again to update ${this.app.name}.`);
        await removeRootFiles([source]);
      }
    }
  }

  private macAppPaths(): string[] {
    return [
      path.join('/Applications', this.app.macOS.app),
      path.join(os.homedir(), 'Applications', this.app.macOS.app),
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

  /** Where the first of the app's commands is on PATH, if any */
  private async installedCommand(): Promise<string | undefined> {
    const $ = getPty();
    for (const command of this.app.linux.commands) {
      const { data, status } = await $.spawnSafe(`command -v ${shellArg(command)}`, { interactive: true });
      if (status === SpawnStatus.SUCCESS && data.trim()) {
        return data.trim().split('\n').at(-1);
      }
    }

    return undefined;
  }

  private async destroyOnMacOS(): Promise<void> {
    const removed = await Utils.uninstallViaPkgMgr(this.app.macOS.cask, { [PackageManager.BREW]: { cask: true } }, PackageManager.BREW)
      .catch(() => false);
    if (removed) {
      return;
    }

    // Installed from the vendor's download or the App Store
    const app = await this.macAppPath();
    if (app) {
      Utils.log(`${this.app.name} wasn't installed with Homebrew: removing ${app}.`);
      // App Store apps belong to root
      await fs.rm(app, { force: true, recursive: true })
        .catch(() => getPty().spawn(`rm -rf ${shellArg(app)}`, { requiresRoot: true }));
    }
  }
}
