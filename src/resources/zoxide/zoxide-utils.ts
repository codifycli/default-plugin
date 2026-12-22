import { Shell } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';

export type HookShell = Shell.BASH | Shell.ZSH;

export const DEFAULT_COMMAND = 'z';

/** Where Codify puts the release binary on Linux */
export const RELEASE_BINARY = '/usr/local/bin/zoxide';

/** Command names zoxide can define: a shell function name, so letters, digits, _ and - */
export const COMMAND_REGEX = /^[A-Za-z_][\w-]*$/;

/** The init line for zsh or bash, also one written by hand (with or without --cmd and other flags) */
export const HOOK_REGEX = /^[^\n#]*zoxide\s+init\s+(?:zsh|bash)\b.*$/m;

export function isHookShell(shell: Shell | undefined): shell is HookShell {
  return shell === Shell.ZSH || shell === Shell.BASH;
}

/** The line zoxide's docs say to add at the end of .zshrc or .bashrc. --cmd is left out for the default z. */
export function hookLine(shell: HookShell, command: string = DEFAULT_COMMAND): string {
  if (!COMMAND_REGEX.test(command)) {
    throw new Error(`"${command}" can't be a zoxide command: use letters, digits, _ and -, e.g. "z" or "cd".`);
  }

  const cmd = command === DEFAULT_COMMAND ? '' : ` --cmd ${command}`;
  return `eval "$(zoxide init ${shell === Shell.ZSH ? 'zsh' : 'bash'}${cmd})"`;
}

export function hasHook(contents: string): boolean {
  return HOOK_REGEX.test(contents);
}

/** The command name the init line in a startup file sets up, or undefined without one */
export function readCommand(contents: string): string | undefined {
  const line = HOOK_REGEX.exec(contents)?.[0];
  if (!line) {
    return undefined;
  }

  return /--cmd(?:\s+|=)['"]?([\w-]+)/.exec(line)?.[1] ?? DEFAULT_COMMAND;
}

/** "zoxide 0.9.9" → "0.9.9" */
export function parseZoxideVersion(output: string): string | null {
  return /zoxide\s+v?(\d+\.\d+\.\d+)/.exec(output)?.[1] ?? null;
}

/** The version in the URL github.com/ajeetdsouza/zoxide/releases/latest redirects to */
export function versionFromReleaseUrl(url: string): string | null {
  return /\/releases\/tag\/v?(\d+\.\d+\.\d+)\/?$/.exec(url)?.[1] ?? null;
}

/** The release archive for this CPU on Linux. The musl builds are static, so they run on every distribution. */
export function linuxReleaseAsset(version: string, arch: string = process.arch): string {
  switch (arch) {
    case 'x64': {
      return `zoxide-${version}-x86_64-unknown-linux-musl.tar.gz`;
    }

    case 'arm64': {
      return `zoxide-${version}-aarch64-unknown-linux-musl.tar.gz`;
    }

    default: {
      throw new Error(`zoxide has no Linux release for this CPU (${arch}). Install it with your package manager and apply again.`);
    }
  }
}

export type InstallKind = 'homebrew' | 'pacman' | 'release' | 'other';

/** Where the zoxide binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string, isArch: boolean): InstallKind {
  if (realPath.includes('/Cellar/zoxide/')) {
    return 'homebrew';
  }

  if (isArch && realPath === '/usr/bin/zoxide') {
    return 'pacman';
  }

  if (realPath === RELEASE_BINARY) {
    return 'release';
  }

  return 'other';
}

/** Where zoxide keeps the folders it learned (_ZO_DATA_DIR, else the platform's data folder) */
export function dataDirectory(env: NodeJS.ProcessEnv = process.env, platform: NodeJS.Platform = process.platform, home = os.homedir()): string {
  if (env._ZO_DATA_DIR) {
    return env._ZO_DATA_DIR;
  }

  if (platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'zoxide');
  }

  return path.join(env.XDG_DATA_HOME || path.join(home, '.local', 'share'), 'zoxide');
}
