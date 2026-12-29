/** Yarn 1 (Classic) is published as `yarn`, Yarn 2 and newer (Berry) as `@yarnpkg/cli-dist`. Corepack takes both. */
export const CLASSIC_REGISTRY_URL = 'https://registry.npmjs.org/yarn';
export const BERRY_REGISTRY_URL = 'https://registry.npmjs.org/@yarnpkg%2Fcli-dist';

/** What Corepack installs when the config names no version: the newest stable Yarn. */
export const DEFAULT_SPEC = 'stable';

/** Corepack asks before downloading a package manager the first time. Codify can't answer it, so it's turned off. */
export const COREPACK_ENV = { COREPACK_ENABLE_DOWNLOAD_PROMPT: '0' };

const STABLE_VERSION = /^\d+\.\d+\.\d+$/;

export function isStableVersion(version: string): boolean {
  return STABLE_VERSION.test(version);
}

/** The stable releases of both packages, newest first. */
export function mergeReleases(classic: string[], berry: string[]): string[] {
  const major = (version: string) => Number(version.split('.')[0]);
  return [...new Set([
    ...classic.filter((version) => major(version) < 2),
    ...berry.filter((version) => major(version) >= 2),
  ])]
    .filter((version) => isStableVersion(version))
    .sort((a, b) => compareVersions(b, a));
}

export function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
}

/** `yarn --version` prints the version last, after any download message from Corepack. */
export function parseYarnVersion(output: string): string | undefined {
  const matches = output.match(/\d+\.\d+\.\d+(?:-[\w.]+)?/g);
  return matches?.at(-1);
}

export type YarnInstallKind = 'corepack' | 'homebrew' | 'npm' | 'unknown';

/** Where a yarn on PATH came from, from the real path of its binary. */
export function installKind(realPath: string): YarnInstallKind {
  const lower = realPath.toLowerCase();
  if (lower.includes('/corepack/')) {
    return 'corepack';
  }

  if (lower.includes('/cellar/yarn/') || lower.includes('/homebrew/opt/yarn/')) {
    return 'homebrew';
  }

  if (lower.includes('/node_modules/yarn/')) {
    return 'npm';
  }

  return 'unknown';
}

export function corepackSpec(version: string | undefined): string {
  return `yarn@${version && version.trim() ? version.trim() : DEFAULT_SPEC}`;
}
