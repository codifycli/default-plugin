import { compareVersions } from '@codifycli/plugin-core';
import path from 'node:path';

export interface CondaEnvironment {
  name: string;
  packages?: string[];
  channels?: string[];
}

/** An installed package, read from its record in <environment>/conda-meta */
export interface InstalledPackage {
  name: string;
  version: string;
}

/** Shells `conda init` has a hook for */
export const CONDA_SHELLS = ['zsh', 'bash', 'fish'];

const RELEASES_URL = 'https://github.com/conda-forge/miniforge/releases/latest/download';

export function miniforgeUrl(system: 'Linux' | 'MacOSX', isArm: boolean): string {
  const arch = isArm ? (system === 'MacOSX' ? 'arm64' : 'aarch64') : 'x86_64';
  return `${RELEASES_URL}/Miniforge3-${system}-${arch}.sh`;
}

/** Where Codify installs conda */
export function miniforgeDirectory(home: string): string {
  return path.join(home, 'miniforge3');
}

/** The folders conda is usually installed in: Miniforge, Miniconda and Anaconda, by their installers or Homebrew. */
export function condaDirectories(home: string): string[] {
  const names = ['miniforge3', 'mambaforge', 'miniconda3', 'anaconda3', 'opt/miniconda3', 'opt/anaconda3'];
  return [
    ...names.map((name) => path.join(home, name)),
    '/opt/miniforge3',
    '/opt/miniconda3',
    '/opt/anaconda3',
    ...['/opt/homebrew', '/usr/local'].flatMap((brew) => [
      `${brew}/Caskroom/miniforge/base`,
      `${brew}/Caskroom/miniconda/base`,
      `${brew}/anaconda3`,
    ]),
  ];
}

/** Name and version from a conda-meta record, named <name>-<version>-<build>.json (the name may contain dashes). */
export function parsePackageRecord(fileName: string): InstalledPackage | undefined {
  const match = fileName.match(/^(.+)-([^-]+)-[^-]+\.json$/);
  return match ? { name: match[1], version: match[2] } : undefined;
}

/**
 * The packages someone asked for in an environment, without their dependencies, from its conda-meta/history:
 *
 *     # update specs: ['python=3.13', 'numpy']
 *     # remove specs: ['numpy']
 */
export function parseRequestedPackages(history: string): string[] {
  const requested = new Map<string, string>();
  for (const line of history.split('\n')) {
    const match = line.match(/^# (update|install|create|remove|uninstall) specs:\s*(.*)$/);
    if (!match) continue;

    const specs = [...match[2].matchAll(/'([^']+)'|"([^"]+)"/g)].map((m) => m[1] ?? m[2]);
    for (const spec of specs) {
      const name = parsePackageSpec(spec)?.name;
      if (!name) continue;
      if (match[1] === 'remove' || match[1] === 'uninstall') {
        requested.delete(name);
      } else {
        requested.set(name, spec);
      }
    }
  }

  return [...requested.values()];
}

/** Splits `conda-forge::numpy>=2` into its name and its version constraint. */
export function parsePackageSpec(spec: string): { name: string; constraint: string } | undefined {
  const match = spec.trim().match(/^(?:[^\s:[\]]+::)?([\w.-]+)\s*(.*)$/);
  if (!match) return undefined;

  // python[version='>=3.12'] is the long way to write a constraint
  const bracket = match[2].match(/^\[.*?version=(?:'([^']*)'|"([^"]*)"|([^\],]*)).*]$/);
  const constraint = match[2].startsWith('[')
    ? (bracket?.[1] ?? bracket?.[2] ?? bracket?.[3] ?? '')
    : match[2];
  return { name: match[1].toLowerCase(), constraint: constraint.trim() };
}

/**
 * Whether a version fits a conda constraint: `=3.13` (any 3.13.x), `==2.1.0`, `>=1.24,<2`, `3.13.*`, `1.8|1.9`. A build
 * string after the version (`=2.5=cuda*`) is left to conda.
 */
export function satisfiesConstraint(constraint: string, version: string): boolean {
  if (!constraint) return true;
  return constraint.split('|').some((option) => option.split(',').every((clause) => satisfiesClause(clause.trim(), version)));
}

function satisfiesClause(clause: string, version: string): boolean {
  const [, operator, rest] = clause.match(/^(==|!=|>=|<=|~=|=|>|<)?\s*(.*)$/)!;
  const wanted = rest.split(/[\s=]/)[0];
  if (!wanted || wanted === '*') return true;

  const isPrefix = wanted.endsWith('*');
  const prefix = wanted.replace(/\.?\*$/, '');
  const startsWith = (p: string) => version === p || version.startsWith(`${p}.`);

  switch (operator) {
    case '>=': {
      return compareVersions(version, prefix) >= 0;
    }

    case '<=': {
      return compareVersions(version, prefix) <= 0;
    }

    case '>': {
      return compareVersions(version, prefix) > 0;
    }

    case '<': {
      return compareVersions(version, prefix) < 0;
    }

    case '!=': {
      return isPrefix ? !startsWith(prefix) : version !== wanted;
    }

    case '~=': {
      return compareVersions(version, wanted) >= 0 && startsWith(wanted.split('.').slice(0, -1).join('.'));
    }

    case '=': {
      return startsWith(prefix);
    }

    default: { // == or a bare version (python 3.13.1), which conda matches exactly
      return isPrefix ? startsWith(prefix) : version === wanted;
    }
  }
}

export function isPackageInstalled(spec: string, installed: InstalledPackage[]): boolean {
  const parsed = parsePackageSpec(spec);
  const match = installed.find((p) => p.name === parsed?.name);
  return Boolean(parsed && match && satisfiesConstraint(parsed.constraint, match.version));
}

/**
 * An environment the way the config wrote it: the declared packages that are installed, and the declared channels
 * (an environment doesn't remember which channels it was created with).
 */
export function describeEnvironment(name: string, installed: InstalledPackage[], desired: CondaEnvironment): CondaEnvironment {
  return {
    name,
    ...(desired.packages && { packages: desired.packages.filter((spec) => isPackageInstalled(spec, installed)) }),
    ...(desired.channels && { channels: desired.channels }),
  };
}

/** Packages installed next to the declared ones are fine, so only a missing package makes environments differ. */
export function isEnvironmentEqual(desired: CondaEnvironment, current: CondaEnvironment): boolean {
  return desired.name === current.name && missingPackages(desired, current).length === 0;
}

export function missingPackages(desired: CondaEnvironment, current: CondaEnvironment | undefined): string[] {
  return (desired.packages ?? []).filter((spec) => !current?.packages?.includes(spec));
}
