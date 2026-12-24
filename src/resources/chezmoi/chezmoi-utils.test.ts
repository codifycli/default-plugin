import { describe, expect, it } from 'vitest';

import {
  hasLocalWork,
  initCommand,
  installKind,
  isSameRepository,
  linuxReleaseAsset,
  normalizeRepository,
  versionFromReleaseUrl,
} from './chezmoi-utils.js';

describe('chezmoi utils', () => {
  it('reads repositories the way chezmoi guesses them', () => {
    expect(normalizeRepository('octocat')).toBe('github.com/octocat/dotfiles');
    expect(normalizeRepository('Octocat/my-dotfiles')).toBe('github.com/octocat/my-dotfiles');
    expect(normalizeRepository('gitlab.com/ada/dots')).toBe('gitlab.com/ada/dots');
    expect(normalizeRepository('sr.ht/~ada')).toBe('git.sr.ht/~ada/dotfiles');
    expect(normalizeRepository('sr.ht/~ada/dots')).toBe('git.sr.ht/~ada/dots');
    expect(normalizeRepository('https://github.com/octocat/dotfiles.git')).toBe('github.com/octocat/dotfiles');
    expect(normalizeRepository('https://octocat@github.com/octocat/dotfiles.git')).toBe('github.com/octocat/dotfiles');
    expect(normalizeRepository('git@github.com:octocat/dotfiles.git')).toBe('github.com/octocat/dotfiles');
    expect(normalizeRepository('ssh://git@github.com/octocat/dotfiles')).toBe('github.com/octocat/dotfiles');
    expect(normalizeRepository('file:///tmp/my-dotfiles/')).toBe('/tmp/my-dotfiles');
  });

  it('compares repositories', () => {
    expect(isSameRepository('octocat', 'git@github.com:octocat/dotfiles.git')).toBe(true);
    expect(isSameRepository('octocat', 'https://github.com/octocat/dotfiles')).toBe(true);
    expect(isSameRepository('octocat', 'octocat/other')).toBe(false);
  });

  it('builds the init command', () => {
    expect(initCommand('octocat')).toBe("chezmoi init --apply 'octocat'");
    expect(initCommand('octocat', { apply: false, ssh: true, branch: 'main' })).toBe("chezmoi init --branch 'main' --ssh 'octocat'");
    expect(initCommand('octocat', { promptValues: { email: "ada@example.com", name: "Ada O'Neil" } }))
      .toBe(String.raw`chezmoi init --apply --promptString 'email=ada@example.com' --promptString 'name=Ada O'\''Neil' 'octocat'`);
    expect(() => initCommand('octocat', { promptValues: { 'a b; rm': 'x' } })).toThrow();
  });

  it('finds the release', () => {
    expect(linuxReleaseAsset('2.75.0', 'x64')).toBe('chezmoi_2.75.0_linux_amd64.tar.gz');
    expect(linuxReleaseAsset('2.75.0', 'arm64')).toBe('chezmoi_2.75.0_linux_arm64.tar.gz');
    expect(() => linuxReleaseAsset('2.75.0', 'ia32')).toThrow();
    expect(versionFromReleaseUrl('https://github.com/twpayne/chezmoi/releases/tag/v2.75.0')).toBe('2.75.0');
    expect(versionFromReleaseUrl('https://github.com/twpayne/chezmoi/releases')).toBeNull();
  });

  it('tells installs apart', () => {
    expect(installKind('/opt/homebrew/Cellar/chezmoi/2.75.0/bin/chezmoi', false)).toBe('homebrew');
    expect(installKind('/usr/bin/chezmoi', true)).toBe('pacman');
    expect(installKind('/usr/local/bin/chezmoi', false)).toBe('release');
    expect(installKind('/home/ada/bin/chezmoi', false)).toBe('other');
  });

  it('finds local work in the source folder', () => {
    expect(hasLocalWork('', '')).toBe(false);
    expect(hasLocalWork(' M dot_zshrc\n', '')).toBe(true);
    expect(hasLocalWork('', 'abc1234 Add vimrc\n')).toBe(true);
  });
});
