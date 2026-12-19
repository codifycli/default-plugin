import os from 'node:os';
import path from 'node:path';

/** Starter configurations Codify can put in ~/.config/nvim */
export const STARTERS = {
  lazyvim: {
    name: 'LazyVim',
    archive: 'https://github.com/LazyVim/starter/archive/refs/heads/main.tar.gz',
  },
  kickstart: {
    name: 'kickstart.nvim',
    archive: 'https://github.com/nvim-lua/kickstart.nvim/archive/refs/heads/master.tar.gz',
  },
} as const;

export type Starter = keyof typeof STARTERS;
export const STARTER_IDS = Object.keys(STARTERS) as [Starter, ...Starter[]];

/** LazyVim's requirement (its README): Neovim 0.11.2 or newer, built with LuaJIT */
export const LAZYVIM_MIN_VERSION = '0.11.2';

/** Where the release tarball is unpacked on Linux, and the link put on PATH */
export const RELEASE_DIR = '/opt/nvim';
export const RELEASE_LINK = '/usr/local/bin/nvim';

/** $XDG_CONFIG_HOME/nvim, else ~/.config/nvim (Neovim's own rule, also on macOS) */
export function nvimConfigDir(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const xdg = env.XDG_CONFIG_HOME?.trim();
  return path.join(xdg ? xdg : path.join(home, '.config'), 'nvim');
}

/** The folders LazyVim's install guide says to move away with the config: plugins, state and cache */
export function nvimDataDirs(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string[] {
  const dataHome = env.XDG_DATA_HOME?.trim() || path.join(home, '.local', 'share');
  const stateHome = env.XDG_STATE_HOME?.trim() || path.join(home, '.local', 'state');
  const cacheHome = env.XDG_CACHE_HOME?.trim() || path.join(home, '.cache');
  return [path.join(dataHome, 'nvim'), path.join(stateHome, 'nvim'), path.join(cacheHome, 'nvim')];
}

/**
 * Which starter a config folder holds, from the files the starters ship. Also finds a starter set up by hand.
 * - LazyVim: lua/config/lazy.lua loads the "LazyVim/LazyVim" plugin
 * - kickstart.nvim: one init.lua that names kickstart in its comments and loads lazy.nvim
 */
export function detectStarter(files: { initLua?: string; lazyLua?: string }): Starter | null {
  if (files.lazyLua?.includes('LazyVim/LazyVim')) {
    return 'lazyvim';
  }

  if (files.initLua && /kickstart/i.test(files.initLua) && files.initLua.includes('lazy')) {
    return 'kickstart';
  }

  return null;
}

/** ~/.config/nvim.bak, or .bak.2, .bak.3 when that is taken: an older backup is never overwritten */
export function backupPath(dir: string, exists: (p: string) => boolean): string {
  let candidate = `${dir}.bak`;
  for (let i = 2; exists(candidate); i++) {
    candidate = `${dir}.bak.${i}`;
  }

  return candidate;
}

/** "NVIM v0.11.5\nBuild type: Release..." -> [0, 11, 5] */
export function parseNvimVersion(output: string): number[] | null {
  const match = /NVIM\s+v?(\d+)\.(\d+)\.(\d+)/.exec(output);
  return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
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

/** Neovim's release tarball for this CPU (named like this since 0.10.4) */
export function linuxReleaseAsset(arch: string = process.arch): string {
  switch (arch) {
    case 'x64': {
      return 'nvim-linux-x86_64.tar.gz';
    }

    case 'arm64': {
      return 'nvim-linux-arm64.tar.gz';
    }

    default: {
      throw new Error(`Neovim has no Linux release for this CPU (${arch}). Install it with your package manager and apply again.`);
    }
  }
}

export type InstallKind = 'homebrew' | 'pacman' | 'release' | 'other';

/** Where the nvim binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string, isArch: boolean): InstallKind {
  if (realPath.includes('/Cellar/neovim/')) {
    return 'homebrew';
  }

  if (isArch && realPath === '/usr/bin/nvim') {
    return 'pacman';
  }

  if (realPath === `${RELEASE_DIR}/bin/nvim`) {
    return 'release';
  }

  return 'other';
}

/** `export EDITOR=nvim` and `export VISUAL=nvim`, so git, crontab -e and the like open Neovim */
export const EDITOR_VARIABLES = ['EDITOR', 'VISUAL'] as const;

export function editorLine(variable: string): string {
  return `export ${variable}=nvim`;
}

/** The export line of EDITOR or VISUAL, whatever it is set to */
export function editorRegex(variable: string): RegExp {
  return new RegExp(`^\\s*export\\s+${variable}=.*$`, 'm');
}

/** True when the last EDITOR line in the startup files sets Neovim (nvim, "nvim" or a full path to it) */
export function isDefaultEditor(contents: string, variable = 'EDITOR'): boolean {
  const regex = new RegExp(`^\\s*export\\s+${variable}=(.*)$`, 'gm');
  let last: string | undefined;
  for (const match of contents.matchAll(regex)) {
    last = match[1].trim().replaceAll(/^["']|["']$/g, '');
  }

  return last !== undefined && /(?:^|\/)nvim$/.test(last);
}
