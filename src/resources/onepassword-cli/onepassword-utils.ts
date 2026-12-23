import { Shell } from '@codifycli/plugin-core';

/** Every repository file Codify writes for the 1Password CLI starts with this line, so destroy only removes its own */
export const CODIFY_MARKER = '# Added by Codify (onepassword-cli resource)';

export const KEY_URL = 'https://downloads.1password.com/linux/keys/1password.asc';
export const APT_REPO_HOST = 'downloads.1password.com/linux/debian';
/** Its own name, so it never replaces the key 1Password's own install guide puts in /usr/share/keyrings */
export const APT_KEY_PATH = '/etc/apt/keyrings/1password-cli.asc';
export const APT_SOURCES_PATH = '/etc/apt/sources.list.d/1password-cli.sources';
export const RPM_REPO_PATH = '/etc/yum.repos.d/1password-cli.repo';

export const BREW_CASK = '1password-cli';
export const LINUX_PACKAGE = '1password-cli';

/** The deb822 version of the source 1Password's guide adds. Its repository is split by architecture. */
export function aptSources(architecture: string): string {
  return `${CODIFY_MARKER}
Types: deb
URIs: https://${APT_REPO_HOST}/${architecture}
Suites: stable
Components: main
Architectures: ${architecture}
Signed-By: ${APT_KEY_PATH}
`;
}

/** The repository 1Password's guide writes to /etc/yum.repos.d for dnf and yum */
export function rpmRepoFile(): string {
  return `${CODIFY_MARKER}
[1password-cli]
name=1Password Stable Channel
baseurl=https://downloads.1password.com/linux/rpm/stable/$basearch
enabled=1
gpgcheck=1
repo_gpgcheck=1
gpgkey=${KEY_URL}
`;
}

export type CompletionShell = Shell.BASH | Shell.ZSH;

export function isCompletionShell(shell: Shell | undefined): shell is CompletionShell {
  return shell === Shell.ZSH || shell === Shell.BASH;
}

/**
 * The line 1Password's docs add to .zshrc or .bashrc. The zsh script defines _op and needs compdef, which only exists
 * after compinit has run (Oh My Zsh runs it, a plain .zshrc often doesn't), so the line loads it first when missing.
 */
export function completionLine(shell: CompletionShell): string {
  return shell === Shell.ZSH
    ? 'command -v op >/dev/null 2>&1 && { (( $+functions[compdef] )) || { autoload -Uz compinit && compinit; }; eval "$(op completion zsh)"; compdef _op op; }'
    : 'command -v op >/dev/null 2>&1 && source <(op completion bash)';
}

/** A completion line in zsh or bash, so one written by hand is found too */
export const COMPLETION_REGEX = /^[^\n#]*\bop\s+completion\s+(?:zsh|bash)\b.*$/m;

export function hasCompletion(contents: string): boolean {
  return COMPLETION_REGEX.test(contents);
}

export type OpInstallKind = 'homebrew-cask' | 'package-manager' | 'other';

/**
 * How the op on PATH was installed, from its real path. The cask runs 1Password's installer package, which puts op in
 * /usr/local/bin. apt and dnf put it in /usr/bin.
 */
export function opInstallKind(realPath: string, caskInstalled: boolean): OpInstallKind {
  if (caskInstalled) {
    return 'homebrew-cask';
  }

  if (realPath === '/usr/bin/op') {
    return 'package-manager';
  }

  return 'other';
}

