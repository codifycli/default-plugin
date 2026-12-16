import { Shell } from '@codifycli/plugin-core';

import { escapeSingleQuoted, unescapeSingleQuoted } from '../../utils/shell-escape.js';

export type HookShell = Shell.BASH | Shell.ZSH;

/** The setting keys of the resource and the variable fzf reads each one from */
export const ENV_VARIABLES = {
  defaultCommand: 'FZF_DEFAULT_COMMAND',
  defaultOptions: 'FZF_DEFAULT_OPTS',
  ctrlTCommand: 'FZF_CTRL_T_COMMAND',
  ctrlTOptions: 'FZF_CTRL_T_OPTS',
} as const;

export type EnvSetting = keyof typeof ENV_VARIABLES;
export const ENV_SETTINGS = Object.keys(ENV_VARIABLES) as EnvSetting[];

/** `source <(fzf --zsh)` or `eval "$(fzf --bash)"`, also written by hand or with a full path. Comments don't count. */
export const HOOK_REGEX = /^[^\n#]*fzf\s+--(?:zsh|bash)\b.*$/m;

/** The line fzf's old install script (~/.fzf/install) adds: it loads the same key bindings */
const LEGACY_HOOK_REGEX = /^[^\n#]*\.fzf\.(?:zsh|bash)\b.*$/m;

/** fzf --zsh / --bash, which print the shell integration, arrived in 0.48.0 */
export const MIN_HOOK_VERSION = '0.48.0';

export function isHookShell(shell: Shell | undefined): shell is HookShell {
  return shell === Shell.ZSH || shell === Shell.BASH;
}

/** The lines fzf's README says to add to .zshrc or .bashrc */
export function hookLine(shell: HookShell): string {
  return shell === Shell.ZSH ? 'source <(fzf --zsh)' : 'eval "$(fzf --bash)"';
}

export function hasHook(contents: string): boolean {
  return HOOK_REGEX.test(contents) || LEGACY_HOOK_REGEX.test(contents);
}

/** Only the line Codify writes (and the same line written by hand). The old ~/.fzf.zsh line belongs to its installer. */
export function hasOwnHook(contents: string): boolean {
  return HOOK_REGEX.test(contents);
}

export function envRegex(variable: string): RegExp {
  return new RegExp(`^\\s*export\\s+${variable}=.*$`, 'm');
}

export function envLine(variable: string, value: string): string {
  return `export ${variable}='${escapeSingleQuoted(value)}'`;
}

/** The value of the last `export NAME=...` line, with its quotes taken off, or undefined when there is none */
export function readEnvValue(contents: string, variable: string): string | undefined {
  const regex = new RegExp(`^\\s*export\\s+${variable}=(.*)$`, 'gm');
  let raw: string | undefined;
  for (const match of contents.matchAll(regex)) {
    raw = match[1].trim();
  }

  if (raw === undefined) {
    return undefined;
  }

  if (raw.startsWith("'") && raw.endsWith("'") && raw.length >= 2) {
    return unescapeSingleQuoted(raw.slice(1, -1));
  }

  if (raw.startsWith('"') && raw.endsWith('"') && raw.length >= 2) {
    return raw.slice(1, -1).replaceAll(String.raw`\"`, '"');
  }

  return raw;
}

/** "0.56.3 (brew)" or "0.44.1 (debian)" -> [0, 56, 3] */
export function parseFzfVersion(output: string): number[] | null {
  const match = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(output);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3] ?? 0)] : null;
}

export function isAtLeast(version: number[], minimum: string): boolean {
  const wanted = minimum.split('.').map(Number);
  for (let i = 0; i < 3; i++) {
    const a = version[i] ?? 0;
    const b = wanted[i] ?? 0;
    if (a !== b) {
      return a > b;
    }
  }

  return true;
}

/** github.com/junegunn/fzf/releases/latest redirects to .../releases/tag/v0.56.3 */
export function versionFromReleaseUrl(url: string): string | null {
  return /\/releases\/tag\/v?(\d+\.\d+\.\d+)\/?$/.exec(url)?.[1] ?? null;
}

/** The release archive for this CPU on Linux. fzf is a static Go binary, so it runs on every distribution. */
export function linuxReleaseAsset(version: string, arch: string = process.arch): string {
  switch (arch) {
    case 'x64': {
      return `fzf-${version}-linux_amd64.tar.gz`;
    }

    case 'arm64': {
      return `fzf-${version}-linux_arm64.tar.gz`;
    }

    default: {
      throw new Error(`fzf has no Linux release for this CPU (${arch}). Install it with your package manager and apply again.`);
    }
  }
}

export type InstallKind = 'homebrew' | 'pacman' | 'release' | 'other';

/** Where the fzf binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string, isArch: boolean): InstallKind {
  if (realPath.includes('/Cellar/fzf/')) {
    return 'homebrew';
  }

  if (isArch && realPath === '/usr/bin/fzf') {
    return 'pacman';
  }

  if (realPath === '/usr/local/bin/fzf') {
    return 'release';
  }

  return 'other';
}
