import { Shell } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import {
  SETTING_KEY_REGEX,
  configSetType,
  hasHook,
  hookLine,
  installKind,
  linuxReleaseAsset,
  parseClientConfigPath,
  parseConfigPrint,
  removeTomlKey,
} from './atuin-utils.js';

describe('atuin utils', () => {
  it('builds and finds the init line', () => {
    expect(hookLine(Shell.ZSH)).toBe('eval "$(atuin init zsh)"');
    expect(hookLine(Shell.BASH)).toBe('eval "$(atuin init bash)"');

    expect(hasHook('export PATH=x\neval "$(atuin init zsh)"\n')).toBe(true);
    expect(hasHook('eval "$(atuin init bash --disable-up-arrow)"')).toBe(true);
    expect(hasHook('# eval "$(atuin init zsh)"\n')).toBe(false);
    expect(hasHook('eval "$(zoxide init zsh)"')).toBe(false);
  });

  it('picks the release for the CPU', () => {
    expect(linuxReleaseAsset('x64')).toBe('atuin-x86_64-unknown-linux-musl.tar.gz');
    expect(linuxReleaseAsset('arm64')).toBe('atuin-aarch64-unknown-linux-musl.tar.gz');
    expect(() => linuxReleaseAsset('ia32')).toThrow();
  });

  it('tells installs apart', () => {
    expect(installKind('/opt/homebrew/Cellar/atuin/18.29.0/bin/atuin', false)).toBe('homebrew');
    expect(installKind('/usr/bin/atuin', true)).toBe('pacman');
    expect(installKind('/usr/bin/atuin', false)).toBe('other');
    expect(installKind('/usr/local/bin/atuin', false)).toBe('release');
    expect(installKind('/home/ada/.atuin/bin/atuin', false)).toBe('other');
  });

  it('reads atuin config print', () => {
    const output = 'bind_up_arrow = false\nstyle = "full"\ninline_height = 25\nhistory_filter = ["^secret"]\n\n[stats]\n\n[daemon]\nenabled = true\n\n[threads.resume]\nfoo = 1\n';
    expect(parseConfigPrint(output)).toEqual({
      bind_up_arrow: false,
      style: 'full',
      inline_height: 25,
      'daemon.enabled': true,
    });
    expect(parseConfigPrint('not = = toml')).toEqual({});
  });

  it('checks setting keys', () => {
    expect(SETTING_KEY_REGEX.test('enter_accept')).toBe(true);
    expect(SETTING_KEY_REGEX.test('daemon.enabled')).toBe(true);
    expect(SETTING_KEY_REGEX.test('a.b.c')).toBe(false);
    expect(SETTING_KEY_REGEX.test('x; rm -rf ~')).toBe(false);
  });

  it('chooses the type for atuin config set', () => {
    expect(configSetType(true)).toBe('boolean');
    expect(configSetType(40)).toBe('integer');
    expect(configSetType(0.5)).toBe('float');
    expect(configSetType('5m')).toBe('string');
  });

  it('finds the config file in atuin info', () => {
    expect(parseClientConfigPath('Config files:\nclient config: "/home/ada/.atuin/config.toml"\nserver config: "/home/ada/.atuin/server.toml"')).toBe('/home/ada/.atuin/config.toml');
    expect(parseClientConfigPath('nothing here')).toBeNull();
  });

  it('removes a key and keeps the comments', () => {
    const file = [
      '## which keys bind',
      '# bind_up_arrow = true',
      'bind_up_arrow = false',
      'style = "full"',
      'history_filter = [',
      '  "^secret",',
      ']',
      'invert = true',
      '',
      '[daemon]',
      '## Enables using the daemon',
      'enabled = true',
      '',
      '[sync]',
      'enabled = false',
    ].join('\n');

    expect(removeTomlKey(file, 'bind_up_arrow')).toBe(file.replace('bind_up_arrow = false\n', ''));
    expect(removeTomlKey(file, 'history_filter')).toBe(file.replace('history_filter = [\n  "^secret",\n]\n', ''));
    expect(removeTomlKey(file, 'daemon.enabled')).toBe(file.replace('## Enables using the daemon\nenabled = true', '## Enables using the daemon'));
    expect(removeTomlKey(file, 'enabled')).toBe(file);
    expect(removeTomlKey(file, 'missing')).toBe(file);
  });
});
