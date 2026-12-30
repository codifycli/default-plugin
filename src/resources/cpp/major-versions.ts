import { ArrayStatefulParameter, getPty, Plan, SpawnStatus, Utils } from '@codifycli/plugin-core';

import {
  detectSystemPackageManager,
  installPackages,
  listInstalledPackages,
  missingFromRepositories,
  SystemPackageManager,
  uninstallPackages,
} from './system-packages.js';

/** "13", "18.1.3" or "gcc 15.1.0" -> the major version. */
export function parseMajorVersion(output: string): string | undefined {
  return output.match(/(\d+)(?:\.\d+)*\s*$/m)?.[1];
}

/** Unique major versions, newest first. */
export function sortMajors(majors: string[]): string[] {
  return [...new Set(majors)].sort((a, b) => Number(b) - Number(a));
}

/** Finds the major versions in a list of installed package names with one regex per package manager (group 1 = major). */
export function parseMajorsFromPackages(pattern: RegExp, installedPackages: string[]): string[] {
  return installedPackages
    .map((name) => name.match(pattern)?.[1])
    .filter((major): major is string => major !== undefined);
}

export interface CompilerVersions {
  /** Shown in messages, e.g. "GCC". */
  displayName: string;
  /** The resource that installs the default version, e.g. "gcc". */
  resourceId: string;
  /** Prints the version of the default compiler. */
  defaultVersionCommand(pm: SystemPackageManager): string;
  /** Installed package names that are a versioned install, with the major in group 1. */
  versionPackagePattern(pm: SystemPackageManager): RegExp;
  /** The packages of one major version. */
  versionPackages(pm: SystemPackageManager, major: string): string[];
}

/**
 * Extra compiler major versions installed next to the default one (gcc-13 / gcc@13, clang-18 / llvm@18). The default
 * version counts as installed, so listing it changes nothing, and it is never removed here: destroying the resource
 * removes it.
 */
export class CompilerVersionsParameter<T extends Record<string, unknown>> extends ArrayStatefulParameter<T, string> {
  constructor(private readonly compiler: CompilerVersions) {
    super();
  }

  async refresh(): Promise<string[] | null> {
    const pm = await detectSystemPackageManager();
    const installed = parseMajorsFromPackages(this.compiler.versionPackagePattern(pm), await listInstalledPackages(pm));
    const defaultMajor = await this.defaultMajor(pm);

    return sortMajors(defaultMajor ? [...installed, defaultMajor] : installed);
  }

  async addItem(major: string, _plan: Plan<T>): Promise<void> {
    const pm = await detectSystemPackageManager();
    if (major === await this.defaultMajor(pm)) {
      return;
    }

    const packages = this.compiler.versionPackages(pm, major);
    const missing = await missingFromRepositories(pm, packages);
    if (missing.length > 0) {
      const defaultMajor = await this.defaultMajor(pm);
      throw new Error(`${this.compiler.displayName} ${major} isn't in Arch's repositories (no ${missing.join(', ')} package). `
        + `Arch packages the current ${this.compiler.displayName}${defaultMajor ? ` (${defaultMajor})` : ''} and only some older releases. `
        + `Run \`pacman -Ss '^${missing[0].replace(/\d+$/, '')}[0-9]+$'\` to see which ones it has.`);
    }

    await installPackages(pm, packages);
  }

  async removeItem(major: string, _plan: Plan<T>): Promise<void> {
    const pm = await detectSystemPackageManager();
    if (major === await this.defaultMajor(pm)) {
      Utils.log(`Keeping ${this.compiler.displayName} ${major}: it is the default version. Destroy the ${this.compiler.resourceId} resource to remove it.`);
      return;
    }

    await uninstallPackages(pm, this.compiler.versionPackages(pm, major));
  }

  private async defaultMajor(pm: SystemPackageManager): Promise<string | undefined> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe(this.compiler.defaultVersionCommand(pm), { interactive: true });
    return status === SpawnStatus.SUCCESS ? parseMajorVersion(data) : undefined;
  }
}
