import { shellArg } from '../../utils/shell-escape.js';

/** Where Codify puts the release binary on Linux */
export const RELEASE_BINARY = '/usr/local/bin/chezmoi';

/** Names of chezmoi template prompts (promptStringOnce . "email" ...) */
export const PROMPT_NAME_REGEX = /^[A-Za-z_][\w.-]*$/;

/**
 * A dotfiles repository in any of the forms chezmoi init takes, reduced to host/path in lowercase, so
 * "octocat", "octocat/dotfiles", "https://github.com/octocat/dotfiles.git" and "git@github.com:octocat/dotfiles.git"
 * all compare equal. chezmoi's own guesses: user → github.com/user/dotfiles, user/repo → github.com/user/repo,
 * site/user/repo → site/user/repo, sr.ht/~user[/repo] → git.sr.ht/~user/dotfiles (or repo).
 */
export function normalizeRepository(value: string): string {
  const trimmed = value.trim();

  // A URL: https://, ssh://, git://, file://
  if (/^[a-z][\d+.a-z-]*:\/\//i.test(trimmed)) {
    try {
      const url = new URL(trimmed);
      return clean(`${url.hostname}${decodeURIComponent(url.pathname)}`);
    } catch {
      return clean(trimmed);
    }
  }

  // scp style: git@github.com:octocat/dotfiles.git
  const scp = /^(?:[^\s/@]+@)?([^\s/:]+):(.+)$/.exec(trimmed);
  if (scp) {
    return clean(`${scp[1]}/${scp[2]}`);
  }

  const parts = trimmed.split('/').filter(Boolean);
  if (parts[0] === 'sr.ht' && parts[1]?.startsWith('~')) {
    return clean(`git.sr.ht/${parts[1]}/${parts[2] ?? 'dotfiles'}`);
  }

  switch (parts.length) {
    case 1: {
      return clean(`github.com/${parts[0]}/dotfiles`);
    }

    case 2: {
      return clean(`github.com/${parts[0]}/${parts[1]}`);
    }

    default: {
      return clean(parts.join('/'));
    }
  }
}

function clean(value: string): string {
  return value.toLowerCase().replace(/\/+$/, '').replace(/\.git$/, '').replace(/\/+$/, '');
}

export function isSameRepository(a: string, b: string): boolean {
  return normalizeRepository(a) === normalizeRepository(b);
}

export interface InitOptions {
  apply?: boolean;
  branch?: string;
  ssh?: boolean;
  promptValues?: Record<string, string>;
}

/** The chezmoi init command that clones the repository into chezmoi's source folder (and applies it) */
export function initCommand(repository: string, options: InitOptions = {}): string {
  const parts = ['chezmoi', 'init'];
  if (options.apply !== false) {
    parts.push('--apply');
  }

  if (options.branch) {
    parts.push('--branch', shellArg(options.branch));
  }

  if (options.ssh) {
    parts.push('--ssh');
  }

  for (const [name, value] of Object.entries(options.promptValues ?? {})) {
    if (!PROMPT_NAME_REGEX.test(name)) {
      throw new Error(`"${name}" can't be a chezmoi prompt name: use letters, digits, _, - and .`);
    }

    parts.push('--promptString', shellArg(`${name}=${value}`));
  }

  parts.push(shellArg(repository.trim()));
  return parts.join(' ');
}

/** The release archive for this CPU on Linux */
export function linuxReleaseAsset(version: string, arch: string = process.arch): string {
  switch (arch) {
    case 'x64': {
      return `chezmoi_${version}_linux_amd64.tar.gz`;
    }

    case 'arm64': {
      return `chezmoi_${version}_linux_arm64.tar.gz`;
    }

    default: {
      throw new Error(`chezmoi has no Linux release for this CPU (${arch}) that Codify knows. Install it with your package manager and apply again.`);
    }
  }
}

/** The version in the URL github.com/twpayne/chezmoi/releases/latest redirects to */
export function versionFromReleaseUrl(url: string): string | null {
  return /\/releases\/tag\/v?(\d+\.\d+\.\d+)\/?$/.exec(url)?.[1] ?? null;
}

export type InstallKind = 'homebrew' | 'pacman' | 'release' | 'other';

/** Where the chezmoi binary came from, from its real path (symlinks resolved), so destroy only removes its own install */
export function installKind(realPath: string, isArch: boolean): InstallKind {
  if (realPath.includes('/Cellar/chezmoi/')) {
    return 'homebrew';
  }

  if (isArch && realPath === '/usr/bin/chezmoi') {
    return 'pacman';
  }

  if (realPath === RELEASE_BINARY) {
    return 'release';
  }

  return 'other';
}

/** Whether the source folder has work that only exists on this computer: changes not committed, or commits not pushed */
export function hasLocalWork(statusOutput: string, unpushedOutput: string): boolean {
  return statusOutput.trim().length > 0 || unpushedOutput.trim().length > 0;
}
