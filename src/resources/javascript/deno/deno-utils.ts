import os from 'node:os';
import path from 'node:path';

const RELEASES_URL = 'https://github.com/denoland/deno/releases';

/** Where Deno lives: $DENO_INSTALL when it is set (Deno's own installer honors it too), else ~/.deno */
export function denoInstallDir(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const custom = env.DENO_INSTALL?.trim();
  if (custom) {
    return custom.startsWith('~/') ? path.join(home, custom.slice(2)) : custom;
  }

  return path.join(home, '.deno');
}

/**
 * The release build for this machine, the way Deno's install script picks it. `rosetta` is an x64 process on Apple
 * Silicon: the native arm64 build is the one to install.
 */
export function denoTarget(platform: string, arch: string, rosetta = false): string {
  if (platform === 'darwin') {
    if (arch === 'arm64' || rosetta) {
      return 'aarch64-apple-darwin';
    }

    if (arch === 'x64') {
      return 'x86_64-apple-darwin';
    }
  }

  if (platform === 'linux') {
    if (arch === 'arm64') {
      return 'aarch64-unknown-linux-gnu';
    }

    if (arch === 'x64') {
      return 'x86_64-unknown-linux-gnu';
    }
  }

  throw new Error(`Deno has no release for ${platform} on this CPU (${arch}).`);
}

/** The zip of a release (the newest when no version is given). It holds a single `deno` binary. */
export function releaseUrl(target: string, version?: string): string {
  return version
    ? `${RELEASES_URL}/download/v${version}/deno-${target}.zip`
    : `${RELEASES_URL}/latest/download/deno-${target}.zip`;
}

/** `v2.5.6` (a release tag, or the end of the URL /releases/latest redirects to) => `2.5.6` */
export function versionFromTag(tag: string): null | string {
  return tag.trim().match(/(?:^|\/)v(\d+\.\d+\.\d+(?:-[\w.]+)?)\/?$/)?.[1] ?? null;
}

/** `deno 2.5.6 (stable, release, aarch64-apple-darwin)` (the first line of deno --version) => `2.5.6` */
export function parseDenoVersion(output: string): null | string {
  return output.match(/^deno (\d+\.\d+\.\d+\S*)/m)?.[1] ?? null;
}

/** The lines Codify adds to the shell startup file: the ones Deno's install script tells you to add */
export function rcLines(installDir: string, home = os.homedir()): string[] {
  const dir = installDir === home || installDir.startsWith(home + path.sep)
    ? `$HOME${installDir.slice(home.length)}`
    : installDir;

  return ['# deno', `export DENO_INSTALL="${dir}"`, 'export PATH="$DENO_INSTALL/bin:$PATH"'];
}

/** A startup file that already puts Deno on PATH (Codify's lines, the install script's env file, or a line written by hand) */
export function hasDenoOnPath(contents: string): boolean {
  return /^[^#\n]*PATH=.*(?:\$DENO_INSTALL\/bin|\.deno\/bin)/m.test(contents)
    || /^\s*(?:\.|source) "?[^"\n]*\.deno\/env"?\s*$/m.test(contents);
}

/** Lines Deno's install script or Codify wrote, removed on destroy */
export const DENO_RC_LINE_REGEXES: RegExp[] = [
  /^# deno$/,
  /^export DENO_INSTALL=.*$/,
  /^export PATH="?\$DENO_INSTALL\/bin:\$PATH"?$/,
  /^(?:\.|source) "?[^"]*\.deno\/env"?$/,
];

export type DenoInstallKind = 'deno-install' | 'homebrew' | 'npm' | 'other';

/** Where the deno binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string, installDir: string): DenoInstallKind {
  if (realPath.startsWith(path.join(installDir, 'bin') + path.sep)) {
    return 'deno-install';
  }

  if (realPath.includes('/Cellar/') || realPath.includes('/homebrew/') || realPath.includes('/linuxbrew/')) {
    return 'homebrew';
  }

  if (realPath.includes('/node_modules/')) {
    return 'npm';
  }

  return 'other';
}
