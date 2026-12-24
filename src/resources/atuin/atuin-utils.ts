import { Shell } from '@codifycli/plugin-core';
import * as TOML from 'smol-toml';

export type HookShell = Shell.BASH | Shell.ZSH;

export type SettingValue = boolean | number | string;

export type Settings = Record<string, SettingValue>;

/** Where Codify puts the release binary on Linux */
export const RELEASE_BINARY = '/usr/local/bin/atuin';

/** A settings key: a name from config.toml, or table.name for one in a table (daemon.enabled) */
export const SETTING_KEY_REGEX = /^[a-z][\d_a-z]*(?:\.[a-z][\d_a-z]*)?$/;

/** The init line for zsh or bash, also one written by hand or by Atuin's installer (with or without flags) */
export const HOOK_REGEX = /^[^\n#]*atuin\s+init\s+(?:zsh|bash)\b.*$/m;

export function isHookShell(shell: Shell | undefined): shell is HookShell {
  return shell === Shell.ZSH || shell === Shell.BASH;
}

/** The line Atuin's docs say to add at the end of .zshrc or .bashrc. Bash needs nothing else: atuin init bash brings its own bash-preexec. */
export function hookLine(shell: HookShell): string {
  return `eval "$(atuin init ${shell === Shell.ZSH ? 'zsh' : 'bash'})"`;
}

export function hasHook(contents: string): boolean {
  return HOOK_REGEX.test(contents);
}

/** The release archive for this CPU on Linux. The musl builds are static, so they run on every distribution. */
export function linuxReleaseAsset(arch: string = process.arch): string {
  switch (arch) {
    case 'x64': {
      return 'atuin-x86_64-unknown-linux-musl.tar.gz';
    }

    case 'arm64': {
      return 'atuin-aarch64-unknown-linux-musl.tar.gz';
    }

    default: {
      throw new Error(`Atuin has no Linux release for this CPU (${arch}). Install it with your package manager and apply again.`);
    }
  }
}

export type InstallKind = 'homebrew' | 'pacman' | 'release' | 'other';

/** Where the atuin binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string, isArch: boolean): InstallKind {
  if (realPath.includes('/Cellar/atuin/')) {
    return 'homebrew';
  }

  if (isArch && realPath === '/usr/bin/atuin') {
    return 'pacman';
  }

  if (realPath === RELEASE_BINARY) {
    return 'release';
  }

  return 'other';
}

/**
 * The settings in the output of `atuin config print` (what config.toml holds), flattened to the keys the settings
 * parameter uses: top level values by name, values one table down as table.name. Lists and deeper tables are left
 * out: Codify doesn't manage them.
 */
export function parseConfigPrint(output: string): Settings {
  let data: Record<string, unknown>;
  try {
    data = TOML.parse(output) as Record<string, unknown>;
  } catch {
    return {};
  }

  const settings: Settings = {};
  for (const [key, value] of Object.entries(data)) {
    if (isSettingValue(value)) {
      settings[key] = value;
    } else if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [childKey, childValue] of Object.entries(value as Record<string, unknown>)) {
        if (isSettingValue(childValue)) {
          settings[`${key}.${childKey}`] = childValue;
        }
      }
    }
  }

  return settings;
}

function isSettingValue(value: unknown): value is SettingValue {
  return typeof value === 'boolean' || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value));
}

/** The type flag of `atuin config set`, so "5m" stays a string and 40 an integer */
export function configSetType(value: SettingValue): 'boolean' | 'float' | 'integer' | 'string' {
  if (typeof value === 'boolean') {
    return 'boolean';
  }

  if (typeof value === 'number') {
    return Number.isInteger(value) ? 'integer' : 'float';
  }

  return 'string';
}

/** The client config path in the output of `atuin info` (~/.atuin/config.toml, or ~/.config/atuin/config.toml on older installs) */
export function parseClientConfigPath(output: string): string | null {
  return /client config:\s*"([^"]+)"/.exec(output)?.[1] ?? null;
}

/**
 * Takes a key out of config.toml and keeps everything else, comments included (atuin config has no unset command).
 * `key` is a top level name or table.name.
 */
export function removeTomlKey(contents: string, key: string): string {
  const [table, name] = key.includes('.') ? key.split('.', 2) : ['', key];
  const keyLine = new RegExp(`^\\s*${escapeRegex(name)}\\s*=`);

  let currentTable = '';
  // While a removed value spans lines: the text that closes it
  let closing: RegExp | null = null;
  const kept: string[] = [];
  for (const line of contents.split('\n')) {
    const header = /^\s*\[\s*([^\]]+?)\s*]\s*(?:#.*)?$/.exec(line);
    if (closing) {
      if (closing.test(line)) {
        closing = null;
      }

      continue;
    }

    if (header) {
      currentTable = header[1];
    } else if (currentTable === table && keyLine.test(line)) {
      // A multi line array or string continues until its brackets or quotes close
      closing = closingPattern(line.slice(line.indexOf('=') + 1));
      continue;
    }

    kept.push(line);
  }

  return kept.join('\n');
}

function closingPattern(value: string): RegExp | null {
  const trimmed = value.trim();
  if (trimmed.startsWith('[')) {
    return /]\s*(?:#.*)?$/.test(trimmed) ? null : /]\s*,?\s*(?:#.*)?$/;
  }

  for (const quotes of ['"""', "'''"]) {
    if (trimmed.startsWith(quotes)) {
      return trimmed.slice(3).includes(quotes) ? null : new RegExp(quotes);
    }
  }

  return null;
}

function escapeRegex(value: string): string {
  return value.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
}
