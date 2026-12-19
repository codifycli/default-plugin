import { Shell } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';
import * as TOML from 'smol-toml';

export type HookShell = Shell.BASH | Shell.ZSH;
export type StarshipSettings = Record<string, unknown>;

/** Matches the init line for zsh or bash, so a line written by hand (or with a full path) is found too */
export const HOOK_REGEX = /^[^\n#]*starship\s+init\s+(?:zsh|bash)\b.*$/m;

/** First line of a starship.toml that Codify wrote from a preset. The name is read back by refresh. */
const PRESET_MARKER_REGEX = /^# Starship preset: ([\w-]+) \(written by Codify\)\n?/;

export const PRESET_NAME_REGEX = /^[a-z0-9][a-z0-9-]*$/;

export function isHookShell(shell: Shell | undefined): shell is HookShell {
  return shell === Shell.ZSH || shell === Shell.BASH;
}

/** The line Starship's docs say to add at the end of .zshrc or .bashrc */
export function hookLine(shell: HookShell): string {
  return `eval "$(starship init ${shell === Shell.ZSH ? 'zsh' : 'bash'})"`;
}

export function hasHook(contents: string): boolean {
  return HOOK_REGEX.test(contents);
}

/** $STARSHIP_CONFIG when it is set, else ~/.config/starship.toml (Starship doesn't read XDG_CONFIG_HOME) */
export function starshipTomlPath(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const custom = env.STARSHIP_CONFIG?.trim();
  if (custom) {
    return custom.startsWith('~/') ? path.join(home, custom.slice(2)) : custom;
  }

  return path.join(home, '.config', 'starship.toml');
}

/** The release archive for this CPU on Linux. The musl builds are static, so they run on every distribution. */
export function linuxReleaseAsset(arch: string = process.arch): string {
  switch (arch) {
    case 'x64': {
      return 'starship-x86_64-unknown-linux-musl.tar.gz';
    }

    case 'arm64': {
      return 'starship-aarch64-unknown-linux-musl.tar.gz';
    }

    default: {
      throw new Error(`Starship has no Linux release for this CPU (${arch}). Install it with cargo install starship instead.`);
    }
  }
}

export type InstallKind = 'homebrew' | 'pacman' | 'release' | 'other';

/** Where the starship binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string, isArch: boolean): InstallKind {
  if (realPath.includes('/Cellar/starship/')) {
    return 'homebrew';
  }

  if (isArch && realPath === '/usr/bin/starship') {
    return 'pacman';
  }

  if (realPath === '/usr/local/bin/starship') {
    return 'release';
  }

  return 'other';
}

export function readPreset(contents: string): string | null {
  return PRESET_MARKER_REGEX.exec(contents)?.[1] ?? null;
}

export function withPresetMarker(contents: string, preset: string): string {
  return `# Starship preset: ${preset} (written by Codify)\n${stripPresetMarker(contents)}`;
}

export function stripPresetMarker(contents: string): string {
  return contents.replace(PRESET_MARKER_REGEX, '');
}

export function parseStarshipToml(contents: string): StarshipSettings {
  return contents.trim() === '' ? {} : TOML.parse(contents) as StarshipSettings;
}

function isTable(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

/**
 * The part of `current` with the same keys as `desired`, down to its leaves. A preset fills the file with dozens of
 * keys: `{ aws: { disabled: true } }` only compares the key it lists.
 */
export function pickSettings(current: StarshipSettings, desired: StarshipSettings): StarshipSettings {
  const result: StarshipSettings = {};
  for (const [key, value] of Object.entries(desired)) {
    if (!(key in current)) {
      continue;
    }

    const currentValue = current[key];
    if (isTable(value) && isTable(currentValue)) {
      result[key] = pickSettings(currentValue, value);
    } else {
      result[key] = currentValue;
    }
  }

  return result;
}

/** Writes the keys of `settings` into `target`, merging tables so the other keys of a module are kept */
export function mergeSettings(target: StarshipSettings, settings: StarshipSettings): StarshipSettings {
  const result: StarshipSettings = { ...target };
  for (const [key, value] of Object.entries(settings)) {
    const existing = result[key];
    result[key] = isTable(value) && isTable(existing) ? mergeSettings(existing, value) : value;
  }

  return result;
}

/** Takes out the leaves listed in `settings`, and the tables that end up empty */
export function removeSettings(target: StarshipSettings, settings: StarshipSettings): StarshipSettings {
  const result: StarshipSettings = { ...target };
  for (const [key, value] of Object.entries(settings)) {
    const existing = result[key];
    if (isTable(value) && isTable(existing)) {
      const remaining = removeSettings(existing, value);
      if (Object.keys(remaining).length === 0) {
        delete result[key];
      } else {
        result[key] = remaining;
      }
    } else {
      delete result[key];
    }
  }

  return result;
}

/** The leaves of `previous` that `next` no longer lists */
export function droppedSettings(previous: StarshipSettings, next: StarshipSettings): StarshipSettings {
  const result: StarshipSettings = {};
  for (const [key, value] of Object.entries(previous)) {
    if (!(key in next)) {
      result[key] = value;
      continue;
    }

    const nextValue = next[key];
    if (isTable(value) && isTable(nextValue)) {
      const dropped = droppedSettings(value, nextValue);
      if (Object.keys(dropped).length > 0) {
        result[key] = dropped;
      }
    }
  }

  return result;
}

/** TOML for the settings, with the preset marker kept as the first line */
export function stringifyStarshipToml(settings: StarshipSettings, preset: string | null): string {
  const body = Object.keys(settings).length === 0 ? '' : TOML.stringify(settings);
  const withNewline = body === '' || body.endsWith('\n') ? body : `${body}\n`;
  return preset ? withPresetMarker(withNewline, preset) : withNewline;
}
