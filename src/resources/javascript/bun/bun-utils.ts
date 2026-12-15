import os from 'node:os';
import path from 'node:path';

const RELEASES_URL = 'https://github.com/oven-sh/bun/releases';

/** Where Bun lives: $BUN_INSTALL when it is set (Bun's own installer honors it too), else ~/.bun */
export function bunInstallDir(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const custom = env.BUN_INSTALL?.trim();
  if (custom) {
    return custom.startsWith('~/') ? path.join(home, custom.slice(2)) : custom;
  }

  return path.join(home, '.bun');
}

export interface CpuInfo {
  /** Node's process.arch */
  arch: string;
  /** The CPU has AVX2. Bun's regular x64 builds need it, older CPUs get the "baseline" build. */
  avx2: boolean;
  /** An x64 process on Apple Silicon (Rosetta 2): the native arm64 build is the one to install */
  rosetta: boolean;
}

/**
 * The release build for this machine, the way Bun's install script picks it: `darwin-aarch64`, `linux-x64`,
 * `linux-x64-baseline` (x64 CPUs without AVX2)...
 */
export function bunTarget(platform: string, cpu: CpuInfo): string {
  if (platform !== 'darwin' && platform !== 'linux') {
    throw new Error(`Bun has no release for ${platform}.`);
  }

  if (cpu.arch === 'arm64' || (platform === 'darwin' && cpu.rosetta)) {
    return `${platform}-aarch64`;
  }

  if (cpu.arch !== 'x64') {
    throw new Error(`Bun has no release for this CPU (${cpu.arch}).`);
  }

  return cpu.avx2 ? `${platform}-x64` : `${platform}-x64-baseline`;
}

/** The zip of a release (the newest when no version is given). It holds bun-<target>/bun. */
export function releaseUrl(target: string, version?: string): string {
  return version
    ? `${RELEASES_URL}/download/bun-v${version}/bun-${target}.zip`
    : `${RELEASES_URL}/latest/download/bun-${target}.zip`;
}

/** `bun-v1.3.4` (a release tag, or the end of the URL /releases/latest redirects to) => `1.3.4` */
export function versionFromTag(tag: string): null | string {
  return tag.trim().match(/bun-v(\d+\.\d+\.\d+(?:-[\w.]+)?)\/?$/)?.[1] ?? null;
}

/** The lines Codify adds to the shell startup file: the ones Bun's install script writes */
export function rcLines(installDir: string, home = os.homedir()): string[] {
  const dir = installDir === home || installDir.startsWith(home + path.sep)
    ? `$HOME${installDir.slice(home.length)}`
    : installDir;

  return ['# bun', `export BUN_INSTALL="${dir}"`, 'export PATH="$BUN_INSTALL/bin:$PATH"'];
}

/** A startup file that already puts Bun on PATH (Codify's lines, the install script's, or a line written by hand) */
export function hasBunOnPath(contents: string): boolean {
  return /^[^#\n]*PATH=.*(?:\$BUN_INSTALL\/bin|\.bun\/bin)/m.test(contents);
}

/** Lines Bun's install script or Codify wrote, removed on destroy */
export const BUN_RC_LINE_REGEXES: RegExp[] = [
  /^# bun$/,
  /^# bun completions$/,
  /^export BUN_INSTALL=.*$/,
  /^export PATH="?\$BUN_INSTALL\/bin:\$PATH"?$/,
  /^\[ -s "[^"]*\.bun\/_bun" \] && source "[^"]*\.bun\/_bun"$/,
];

export type BunInstallKind = 'bun-install' | 'homebrew' | 'npm' | 'other';

/** Where the bun binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string, installDir: string): BunInstallKind {
  if (realPath.startsWith(path.join(installDir, 'bin') + path.sep)) {
    return 'bun-install';
  }

  if (realPath.includes('/Cellar/') || realPath.includes('/homebrew/') || realPath.includes('/linuxbrew/')) {
    return 'homebrew';
  }

  if (realPath.includes('/node_modules/')) {
    return 'npm';
  }

  return 'other';
}

/** `typescript@5.7.2` => `typescript`, `@biomejs/biome@1.9.4` => `@biomejs/biome` */
export function packageName(spec: string): string {
  const at = spec.lastIndexOf('@');
  return at > 0 ? spec.slice(0, at) : spec;
}

/**
 * The packages in `bun pm ls -g`:
 * ```
 * /home/ada/.bun/install/global node_modules (2)
 * ├── @biomejs/biome@1.9.4
 * └── typescript@5.7.2
 * ```
 */
export function parseGlobalPackages(output: string): Array<{ name: string; version: string }> {
  const packages: Array<{ name: string; version: string }> = [];
  // eslint-disable-next-line no-control-regex
  for (const line of output.replaceAll(/\u001B\[[\d;]*m/g, '').split(/\r?\n/)) {
    const match = line.match(/^\s*[├└]──\s+(\S+)\s*$/);
    if (!match) {
      continue;
    }

    const spec = match[1];
    const name = packageName(spec);
    packages.push({ name, version: spec.slice(name.length + 1) });
  }

  return packages;
}
