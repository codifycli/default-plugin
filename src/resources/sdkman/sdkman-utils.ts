import os from 'node:os';
import path from 'node:path';

import { shellArg } from '../../utils/shell-escape.js';

/** A candidate in the config: its name (any version will do), or its name with the exact version to install */
export type SdkmanCandidate = string | {
  name: string;
  version?: string;
};

/** Candidate names are lowercase words, e.g. java, gradle, springboot, visualvm */
export const CANDIDATE_NAME_REGEX = /^[a-z][\da-z]*$/;

/** Versions as `sdk list <candidate>` prints them, e.g. 3.9.9, 21.0.5-tem, 2.1.0-RC */
export const CANDIDATE_VERSION_REGEX = /^[\w][\w.+-]*$/;

/** The official installer. rcupdate=false: Codify writes the startup lines itself, so it can remove them again */
export const INSTALL_SCRIPT_URL = 'https://get.sdkman.io?rcupdate=false';

/** Where SDKMAN lives: SDKMAN_DIR when it is set, else ~/.sdkman */
export function sdkmanDir(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const dir = env.SDKMAN_DIR?.trim();
  return dir && dir.startsWith('/') ? dir : path.join(home, '.sdkman');
}

export function initScript(dir: string): string {
  return path.join(dir, 'bin', 'sdkman-init.sh');
}

export function candidatesDir(dir: string): string {
  return path.join(dir, 'candidates');
}

export function candidateName(item: SdkmanCandidate): string {
  return typeof item === 'string' ? item : item.name;
}

export function candidateVersion(item: SdkmanCandidate): string | undefined {
  return typeof item === 'string' ? undefined : item.version;
}

/**
 * Whether an installed candidate satisfies a desired one: the same name, and the same version when the config pins
 * one. A plain name is met by any installed version.
 */
export function isSameCandidate(desired: SdkmanCandidate, current: SdkmanCandidate): boolean {
  if (candidateName(desired) !== candidateName(current)) {
    return false;
  }

  const wanted = candidateVersion(desired);
  return wanted === undefined || wanted === candidateVersion(current);
}

/** Installed versions by candidate, as read from ~/.sdkman/candidates/<name>/<version> */
export type InstalledCandidates = Map<string, string[]>;

/** The version folders of a candidate: everything except the `current` link to the default one */
export function versionFolders(entries: string[]): string[] {
  return entries
    .filter((entry) => entry !== 'current' && !entry.startsWith('.') && CANDIDATE_VERSION_REGEX.test(entry))
    .sort();
}

/**
 * What the config sees: each desired candidate as it was written when it is installed, then every other installed
 * version as { name, version }. A plain name covers all versions of its candidate, so they aren't listed again.
 */
export function toConfigItems(installed: InstalledCandidates, desired: SdkmanCandidate[] | null): SdkmanCandidate[] {
  const result: SdkmanCandidate[] = [];
  const covered = new Set<string>();

  for (const item of desired ?? []) {
    const name = candidateName(item);
    const versions = installed.get(name) ?? [];
    const version = candidateVersion(item);

    if (version === undefined) {
      if (versions.length > 0) {
        result.push(item);
        for (const v of versions) covered.add(`${name}/${v}`);
      }
    } else if (versions.includes(version)) {
      result.push(item);
      covered.add(`${name}/${version}`);
    }
  }

  for (const [name, versions] of [...installed.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    for (const version of versions) {
      if (!covered.has(`${name}/${version}`)) {
        result.push({ name, version });
      }
    }
  }

  return result;
}

/** A bash script that loads SDKMAN and runs sdk commands. The user's own config file isn't changed. */
export function sdkScript(dir: string, commands: string[]): string {
  return [
    `export SDKMAN_DIR=${shellArg(dir)}`,
    `source ${shellArg(initScript(dir))}`,
    ...commands,
  ].join('\n');
}

/**
 * sdk install asks "Do you want ... to be set as default? (Y/n)" when another version is installed. sdk reads its
 * config file again on every call, so a sdkman_auto_answer variable set before it doesn't count: the answer comes from
 * yes instead, and the version installed last becomes the default.
 */
export function installCommand(item: SdkmanCandidate): string {
  const version = candidateVersion(item);
  return ['yes | sdk install', shellArg(candidateName(item)), version ? shellArg(version) : undefined].filter(Boolean).join(' ');
}

/** SDKMAN needs Bash 4 or newer. macOS ships Bash 3.2, so Homebrew's bash runs it there. */
export function isSupportedBash(versionOutput: string): boolean {
  const major = Number.parseInt(/version (\d+)\./.exec(versionOutput)?.[1] ?? '', 10);
  return major >= 4;
}

/** The lines Codify adds to the shell startup file, the same ones SDKMAN's installer writes */
export function startupLines(dir: string, home = os.homedir()): string[] {
  const value = dir === path.join(home, '.sdkman') ? '$HOME/.sdkman' : dir;
  return [
    `export SDKMAN_DIR="${value}"`,
    '[[ -s "$SDKMAN_DIR/bin/sdkman-init.sh" ]] && source "$SDKMAN_DIR/bin/sdkman-init.sh"',
  ];
}

/** Lines that load SDKMAN, ours or the ones its installer wrote (export SDKMAN_DIR, sourcing sdkman-init.sh) */
export const INIT_LINE_REGEX = /^[^\n#]*sdkman-init\.sh.*$/m;
export const DIR_LINE_REGEX = /^\s*export\s+SDKMAN_DIR=.*$/m;
export const INSTALLER_COMMENT = '#THIS MUST BE AT THE END OF THE FILE FOR SDKMAN TO WORK!!!';

export function hasInitLine(contents: string): boolean {
  return INIT_LINE_REGEX.test(contents);
}

/** Candidate names from https://api.sdkman.io/2/candidates/all, a comma separated list */
export function parseCandidateList(text: string): string[] {
  return text
    .split(',')
    .map((name) => name.trim())
    .filter((name) => CANDIDATE_NAME_REGEX.test(name));
}
