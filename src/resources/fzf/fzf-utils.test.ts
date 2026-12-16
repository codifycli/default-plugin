import { Shell } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import {
  envLine,
  envRegex,
  hasHook,
  hasOwnHook,
  hookLine,
  installKind,
  isAtLeast,
  linuxReleaseAsset,
  parseFzfVersion,
  readEnvValue,
  versionFromReleaseUrl,
} from './fzf-utils.js';

describe('fzf helpers', () => {
  it('writes the shell integration line for zsh and bash', () => {
    expect(hookLine(Shell.ZSH)).toBe('source <(fzf --zsh)');
    expect(hookLine(Shell.BASH)).toBe('eval "$(fzf --bash)"');
  });

  it('finds the integration line, also written by hand or by the old installer', () => {
    expect(hasHook('export PATH=/x:$PATH\nsource <(fzf --zsh)\n')).toBe(true);
    expect(hasHook('eval "$(/opt/homebrew/bin/fzf --bash)"')).toBe(true);
    expect(hasHook('[ -f ~/.fzf.zsh ] && source ~/.fzf.zsh')).toBe(true);
    expect(hasHook('# source <(fzf --zsh)')).toBe(false);
    expect(hasHook('alias f=fzf')).toBe(false);

    expect(hasOwnHook('[ -f ~/.fzf.zsh ] && source ~/.fzf.zsh')).toBe(false);
    expect(hasOwnHook('source <(fzf --zsh)')).toBe(true);
  });

  it('writes and reads back settings with quotes in them', () => {
    const value = '--preview \'bat --color=always {}\' --height 40%';
    const line = envLine('FZF_CTRL_T_OPTS', value);
    expect(line).toBe(String.raw`export FZF_CTRL_T_OPTS='--preview '\''bat --color=always {}'\'' --height 40%'`);
    expect(readEnvValue(`# fzf\n${line}\n`, 'FZF_CTRL_T_OPTS')).toBe(value);
  });

  it('reads values written by hand, the last one winning', () => {
    const contents = [
      'export FZF_DEFAULT_OPTS="--height 50%"',
      'export FZF_DEFAULT_COMMAND=fd',
      'export FZF_DEFAULT_OPTS="--height 40% --border"',
    ].join('\n');
    expect(readEnvValue(contents, 'FZF_DEFAULT_OPTS')).toBe('--height 40% --border');
    expect(readEnvValue(contents, 'FZF_DEFAULT_COMMAND')).toBe('fd');
    expect(readEnvValue(contents, 'FZF_CTRL_T_OPTS')).toBeUndefined();
    // FZF_DEFAULT_OPTS_FILE is another variable
    expect(readEnvValue('export FZF_DEFAULT_OPTS_FILE=~/.fzfrc', 'FZF_DEFAULT_OPTS')).toBeUndefined();
  });

  it('matches only the export line of its own variable', () => {
    expect(envRegex('FZF_DEFAULT_OPTS').test('  export FZF_DEFAULT_OPTS=\'x\'')).toBe(true);
    expect(envRegex('FZF_DEFAULT_OPTS').test('export FZF_DEFAULT_OPTS_FILE=x')).toBe(false);
    expect(envRegex('FZF_DEFAULT_OPTS').test('# export FZF_DEFAULT_OPTS=x')).toBe(false);
  });

  it('parses versions and compares them', () => {
    expect(parseFzfVersion('0.56.3 (brew)')).toEqual([0, 56, 3]);
    expect(parseFzfVersion('0.44 (debian)')).toEqual([0, 44, 0]);
    expect(parseFzfVersion('zsh: command not found')).toBeNull();
    expect(isAtLeast([0, 48, 0], '0.48.0')).toBe(true);
    expect(isAtLeast([0, 56, 3], '0.48.0')).toBe(true);
    expect(isAtLeast([0, 44, 1], '0.48.0')).toBe(false);
    expect(isAtLeast([1, 0, 0], '0.48.0')).toBe(true);
  });

  it('reads the version from the latest release redirect', () => {
    expect(versionFromReleaseUrl('https://github.com/junegunn/fzf/releases/tag/v0.56.3')).toBe('0.56.3');
    expect(versionFromReleaseUrl('https://github.com/junegunn/fzf/releases/latest')).toBeNull();
  });

  it('picks the Linux release for the CPU', () => {
    expect(linuxReleaseAsset('0.56.3', 'x64')).toBe('fzf-0.56.3-linux_amd64.tar.gz');
    expect(linuxReleaseAsset('0.56.3', 'arm64')).toBe('fzf-0.56.3-linux_arm64.tar.gz');
    expect(() => linuxReleaseAsset('0.56.3', 'ia32')).toThrow(/package manager/);
  });

  it('tells where fzf was installed from', () => {
    expect(installKind('/opt/homebrew/Cellar/fzf/0.56.3/bin/fzf', false)).toBe('homebrew');
    expect(installKind('/usr/bin/fzf', true)).toBe('pacman');
    expect(installKind('/usr/bin/fzf', false)).toBe('other');
    expect(installKind('/usr/local/bin/fzf', false)).toBe('release');
    expect(installKind('/home/me/.fzf/bin/fzf', false)).toBe('other');
  });
});
