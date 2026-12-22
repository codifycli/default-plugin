import { Shell } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import {
  dataDirectory,
  hasHook,
  hookLine,
  installKind,
  linuxReleaseAsset,
  parseZoxideVersion,
  readCommand,
  versionFromReleaseUrl,
} from './zoxide-utils.js';

describe('zoxide utils', () => {
  it('builds the init line', () => {
    expect(hookLine(Shell.ZSH)).toBe('eval "$(zoxide init zsh)"');
    expect(hookLine(Shell.BASH, 'cd')).toBe('eval "$(zoxide init bash --cmd cd)"');
    expect(hookLine(Shell.ZSH, 'z')).toBe('eval "$(zoxide init zsh)"');
    expect(() => hookLine(Shell.ZSH, 'cd; rm -rf ~')).toThrow();
  });

  it('finds the init line and its command', () => {
    expect(hasHook('export PATH=x\neval "$(zoxide init zsh)"\n')).toBe(true);
    expect(hasHook('# eval "$(zoxide init zsh)"\n')).toBe(false);
    expect(hasHook('eval "$(direnv hook zsh)"')).toBe(false);

    expect(readCommand('eval "$(zoxide init zsh)"')).toBe('z');
    expect(readCommand('eval "$(zoxide init bash --cmd cd)"')).toBe('cd');
    expect(readCommand('eval "$(zoxide init zsh --cmd=j --hook prompt)"')).toBe('j');
    expect(readCommand('alias ll="ls -l"')).toBeUndefined();
  });

  it('reads versions', () => {
    expect(parseZoxideVersion('zoxide 0.9.9\n')).toBe('0.9.9');
    expect(parseZoxideVersion('zoxide v0.4.3')).toBe('0.4.3');
    expect(parseZoxideVersion('command not found')).toBeNull();
    expect(versionFromReleaseUrl('https://github.com/ajeetdsouza/zoxide/releases/tag/v0.9.9')).toBe('0.9.9');
    expect(versionFromReleaseUrl('https://github.com/ajeetdsouza/zoxide/releases')).toBeNull();
  });

  it('picks the release for the CPU', () => {
    expect(linuxReleaseAsset('0.9.9', 'x64')).toBe('zoxide-0.9.9-x86_64-unknown-linux-musl.tar.gz');
    expect(linuxReleaseAsset('0.9.9', 'arm64')).toBe('zoxide-0.9.9-aarch64-unknown-linux-musl.tar.gz');
    expect(() => linuxReleaseAsset('0.9.9', 'ia32')).toThrow();
  });

  it('tells where zoxide was installed from', () => {
    expect(installKind('/opt/homebrew/Cellar/zoxide/0.9.9/bin/zoxide', false)).toBe('homebrew');
    expect(installKind('/usr/bin/zoxide', true)).toBe('pacman');
    expect(installKind('/usr/bin/zoxide', false)).toBe('other');
    expect(installKind('/usr/local/bin/zoxide', false)).toBe('release');
    expect(installKind('/home/me/.cargo/bin/zoxide', false)).toBe('other');
  });

  it('finds the data folder', () => {
    expect(dataDirectory({}, 'darwin', '/Users/me')).toBe('/Users/me/Library/Application Support/zoxide');
    expect(dataDirectory({}, 'linux', '/home/me')).toBe('/home/me/.local/share/zoxide');
    expect(dataDirectory({ XDG_DATA_HOME: '/data' }, 'linux', '/home/me')).toBe('/data/zoxide');
    expect(dataDirectory({ _ZO_DATA_DIR: '/z' }, 'linux', '/home/me')).toBe('/z');
  });
});
