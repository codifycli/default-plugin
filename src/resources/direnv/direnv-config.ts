import { Shell } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';
import * as TOML from 'smol-toml';

export type HookShell = Shell.BASH | Shell.ZSH;

export interface DirenvSettings {
  /** global.load_dotenv: load .env files as well as .envrc */
  loadDotenv: boolean;
  /** whitelist.prefix: folders whose .envrc files load without `direnv allow` */
  trustedDirectories: string[];
}

export interface DirenvSettingsChange {
  loadDotenv?: boolean;
  /** Folders to add to whitelist.prefix */
  addTrusted?: string[];
  /** Folders to take out of whitelist.prefix */
  removeTrusted?: string[];
}

/** Matches the hook line for any shell, so a hook written by hand is found too */
export const HOOK_REGEX = /^[^\n#]*direnv\s+hook\s+(?:zsh|bash)\b.*$/m;

export function isHookShell(shell: Shell | undefined): shell is HookShell {
  return shell === Shell.ZSH || shell === Shell.BASH;
}

/** The line direnv's docs say to add at the end of .zshrc or .bashrc */
export function hookLine(shell: HookShell): string {
  return `eval "$(direnv hook ${shell === Shell.ZSH ? 'zsh' : 'bash'})"`;
}

export function hasHook(contents: string): boolean {
  return HOOK_REGEX.test(contents);
}

/** ~/.config/direnv/direnv.toml, or under $XDG_CONFIG_HOME when it is set */
export function direnvTomlPath(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const configHome = env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.trim() !== ''
    ? env.XDG_CONFIG_HOME
    : path.join(home, '.config');
  return path.join(configHome, 'direnv', 'direnv.toml');
}

export function expandHome(value: string, home = os.homedir()): string {
  if (value === '~') {
    return home;
  }

  if (value.startsWith('~/')) {
    return path.join(home, value.slice(2));
  }

  return value;
}

/** Folder paths compare equal with or without a trailing slash */
function normalizeDirectory(value: string, home: string): string {
  const expanded = expandHome(value, home);
  return expanded.length > 1 ? expanded.replace(/\/+$/, '') : expanded;
}

export function readDirenvSettings(contents: string): DirenvSettings {
  const parsed = contents.trim() === '' ? {} : TOML.parse(contents) as Record<string, any>;
  const prefix = parsed.whitelist?.prefix;

  return {
    loadDotenv: parsed.global?.load_dotenv === true,
    trustedDirectories: Array.isArray(prefix) ? prefix.filter((p): p is string => typeof p === 'string') : [],
  };
}

/**
 * Applies the change to the contents of direnv.toml and returns the new contents. Other keys are kept. Folders are
 * written as absolute paths, since direnv compares them with the folder of each .envrc.
 */
export function updateDirenvToml(contents: string, change: DirenvSettingsChange, home = os.homedir()): string {
  const parsed = contents.trim() === '' ? {} : TOML.parse(contents) as Record<string, any>;

  if (change.loadDotenv !== undefined) {
    parsed.global = { ...parsed.global, load_dotenv: change.loadDotenv };
  }

  if (change.addTrusted || change.removeTrusted) {
    const remove = new Set((change.removeTrusted ?? []).map((d) => normalizeDirectory(d, home)));
    const current: string[] = Array.isArray(parsed.whitelist?.prefix) ? parsed.whitelist.prefix : [];

    const result: string[] = [];
    for (const directory of [...current, ...(change.addTrusted ?? [])]) {
      const normalized = normalizeDirectory(directory, home);
      const isNew = (change.addTrusted ?? []).some((d) => normalizeDirectory(d, home) === normalized);
      if ((remove.has(normalized) && !isNew) || result.some((d) => normalizeDirectory(d, home) === normalized)) {
        continue;
      }

      result.push(normalized);
    }

    parsed.whitelist = { ...parsed.whitelist, prefix: result };
    if (result.length === 0) {
      delete parsed.whitelist.prefix;
      if (Object.keys(parsed.whitelist).length === 0) {
        delete parsed.whitelist;
      }
    }
  }

  const output = TOML.stringify(parsed);
  return output.endsWith('\n') || output === '' ? output : `${output}\n`;
}
