import os from 'node:os';
import path from 'node:path';

import { shellArg, shellArgs } from '../../../utils/shell-escape.js';

/** A package in the config: a name (with an optional version spec), or the name with its install options */
export type PipxPackage = string | {
  name: string;
  includeDeps?: boolean;
  inject?: string[];
};

/** What `pipx list --json` says about one installed app */
export interface InstalledPipxPackage {
  /** The venv name, which is the package's normalized name */
  name: string;
  includeDeps: boolean;
  /** Names of the packages injected into the venv with pipx inject */
  inject: string[];
}

/** pipx installs into ~/.local/bin unless PIPX_BIN_DIR says otherwise */
export const DEFAULT_PIPX_BIN_DIR = path.join(os.homedir(), '.local', 'bin');

/** Matches the name at the start of a requirement: "black==24.1.0" → "black", "httpie[socks]" → "httpie" */
const NAME_REGEX = /^[A-Za-z\d](?:[\w.-]*[A-Za-z\d])?/;

/** PyPI treats -, _ and . the same and ignores case (PEP 503), and pipx names its venvs that way */
export function normalizeName(name: string): string {
  return name.trim().toLowerCase().replaceAll(/[-_.]+/g, '-');
}

/** The package name of a requirement like "black==24.1.0", normalized */
export function requirementName(requirement: string): string {
  const match = NAME_REGEX.exec(requirement.trim());
  return normalizeName(match?.[0] ?? requirement);
}

export function packageSpec(item: PipxPackage): string {
  return typeof item === 'string' ? item : item.name;
}

export function packageName(item: PipxPackage): string {
  return requirementName(packageSpec(item));
}

/**
 * Same package with the same options. A version spec is only used to install, so it isn't compared, and a plain
 * name matches the package however it was installed.
 */
export function isSamePackage(a: PipxPackage, b: PipxPackage): boolean {
  if (packageName(a) !== packageName(b)) {
    return false;
  }

  if (typeof a === 'string' || typeof b === 'string') {
    return true;
  }

  if (Boolean(a.includeDeps) !== Boolean(b.includeDeps)) {
    return false;
  }

  const aInject = (a.inject ?? []).map(requirementName).sort();
  const bInject = (b.inject ?? []).map(requirementName).sort();
  return aInject.length === bInject.length && aInject.every((name, idx) => name === bInject[idx]);
}

interface PipxListJson {
  venvs?: Record<string, {
    metadata?: {
      main_package?: { package?: string; include_dependencies?: boolean };
      injected_packages?: Record<string, { package?: string }>;
    };
  }>;
}

/** Parses `pipx list --json`. Returns null when the output isn't pipx's JSON. */
export function parsePipxList(output: string): InstalledPipxPackage[] | null {
  const start = output.indexOf('{');
  if (start === -1) {
    return null;
  }

  let json: PipxListJson;
  try {
    json = JSON.parse(output.slice(start)) as PipxListJson;
  } catch {
    return null;
  }

  if (!json.venvs || typeof json.venvs !== 'object') {
    return null;
  }

  return Object.entries(json.venvs).map(([venv, info]) => ({
    name: normalizeName(info.metadata?.main_package?.package ?? venv),
    includeDeps: Boolean(info.metadata?.main_package?.include_dependencies),
    inject: Object.entries(info.metadata?.injected_packages ?? {})
      .map(([key, injected]) => normalizeName(injected.package ?? key))
      .sort(),
  }));
}

/**
 * Parses one environment's pipx_metadata.json (what pipx list reads), or returns null when it isn't pipx's metadata.
 * Used when pipx list fails as a whole, for example when another environment was made by a newer pipx.
 */
export function parseVenvMetadata(venv: string, contents: string): InstalledPipxPackage | null {
  let metadata: { main_package?: { package?: string; include_dependencies?: boolean }; injected_packages?: Record<string, { package?: string }> };
  try {
    metadata = JSON.parse(contents);
  } catch {
    return null;
  }

  if (!metadata?.main_package) {
    return null;
  }

  return {
    name: normalizeName(metadata.main_package.package ?? venv),
    includeDeps: Boolean(metadata.main_package.include_dependencies),
    inject: Object.entries(metadata.injected_packages ?? {})
      .map(([key, injected]) => normalizeName(injected.package ?? key))
      .sort(),
  };
}

/**
 * The installed packages, written the way the config writes them so the plan only shows real differences: a package
 * the config lists as an object comes back as an object, everything else as its name.
 */
export function toConfigItems(installed: InstalledPipxPackage[], desired: PipxPackage[] | null): PipxPackage[] {
  return installed.map((pkg) => {
    const wanted = desired?.find((item) => packageName(item) === pkg.name);
    if (wanted === undefined) {
      return pkg.name;
    }

    // A plain name only asks for the package: how it was installed and what was injected by hand are left alone
    if (typeof wanted === 'string') {
      return wanted;
    }

    // Keep the config's spelling of injected packages that are installed
    const inject = pkg.inject.map((name) => wanted.inject?.find((spec) => requirementName(spec) === name) ?? name);
    return {
      name: wanted.name,
      ...(pkg.includeDeps || wanted.includeDeps !== undefined ? { includeDeps: pkg.includeDeps } : {}),
      ...(inject.length > 0 || wanted.inject !== undefined ? { inject } : {}),
    };
  });
}

export function installCommand(item: PipxPackage): string {
  const flags = typeof item !== 'string' && item.includeDeps ? ' --include-deps' : '';
  return `pipx install${flags} ${shellArg(packageSpec(item))}`;
}

/** pipx inject for the extra packages of an item, or null when it has none */
export function injectCommand(item: PipxPackage): string | null {
  if (typeof item === 'string' || !item.inject?.length) {
    return null;
  }

  return `pipx inject ${shellArg(packageName(item))} ${shellArgs(item.inject)}`;
}

export function uninstallCommand(item: PipxPackage): string {
  return `pipx uninstall ${shellArg(packageName(item))}`;
}
