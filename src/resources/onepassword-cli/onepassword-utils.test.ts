import { Shell } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { CODIFY_MARKER, aptSources, completionLine, hasCompletion, opInstallKind, rpmRepoFile } from './onepassword-utils.js';

describe('1Password CLI utils', () => {
  it('writes the repositories with the marker', () => {
    const sources = aptSources('arm64');
    expect(sources.startsWith(CODIFY_MARKER)).toBe(true);
    expect(sources).toContain('URIs: https://downloads.1password.com/linux/debian/arm64');
    expect(sources).toContain('Signed-By: /etc/apt/keyrings/1password-cli.asc');

    const repo = rpmRepoFile();
    expect(repo.startsWith(CODIFY_MARKER)).toBe(true);
    expect(repo).toContain('baseurl=https://downloads.1password.com/linux/rpm/stable/$basearch');
  });

  it('finds its completion line and ones written by hand', () => {
    expect(hasCompletion(completionLine(Shell.ZSH))).toBe(true);
    expect(hasCompletion(completionLine(Shell.BASH))).toBe(true);
    expect(hasCompletion('eval "$(op completion zsh)"; compdef _op op')).toBe(true);
    expect(hasCompletion('# eval "$(op completion zsh)"')).toBe(false);
    expect(hasCompletion('source <(kubectl completion zsh)')).toBe(false);
  });

  it('tells how op was installed', () => {
    expect(opInstallKind('/usr/local/bin/op', true)).toBe('homebrew-cask');
    expect(opInstallKind('/usr/bin/op', false)).toBe('package-manager');
    expect(opInstallKind('/home/ada/bin/op', false)).toBe('other');
  });
});
