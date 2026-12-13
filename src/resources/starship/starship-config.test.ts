import { Shell } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import {
  droppedSettings,
  hasHook,
  hookLine,
  installKind,
  linuxReleaseAsset,
  mergeSettings,
  parseStarshipToml,
  pickSettings,
  readPreset,
  removeSettings,
  starshipTomlPath,
  stringifyStarshipToml,
  stripPresetMarker,
  withPresetMarker,
} from './starship-config.js';

describe('starship config helpers', () => {
  it('writes the init line for zsh and bash', () => {
    expect(hookLine(Shell.ZSH)).toBe('eval "$(starship init zsh)"');
    expect(hookLine(Shell.BASH)).toBe('eval "$(starship init bash)"');
  });

  it('finds init lines written by hand and ignores comments', () => {
    expect(hasHook('export PATH=/x:$PATH\neval "$(starship init zsh)"\n')).toBe(true);
    expect(hasHook('eval "$(/opt/homebrew/bin/starship init bash)"')).toBe(true);
    expect(hasHook('# eval "$(starship init zsh)"')).toBe(false);
    expect(hasHook('alias s=starship')).toBe(false);
  });

  it('finds starship.toml', () => {
    expect(starshipTomlPath({}, '/home/me')).toBe('/home/me/.config/starship.toml');
    expect(starshipTomlPath({ STARSHIP_CONFIG: '~/dotfiles/starship.toml' }, '/home/me')).toBe('/home/me/dotfiles/starship.toml');
    expect(starshipTomlPath({ STARSHIP_CONFIG: '/etc/starship.toml' }, '/home/me')).toBe('/etc/starship.toml');
  });

  it('picks the Linux release for the CPU', () => {
    expect(linuxReleaseAsset('x64')).toBe('starship-x86_64-unknown-linux-musl.tar.gz');
    expect(linuxReleaseAsset('arm64')).toBe('starship-aarch64-unknown-linux-musl.tar.gz');
    expect(() => linuxReleaseAsset('ia32')).toThrow(/cargo install/);
  });

  it('tells where starship was installed from', () => {
    expect(installKind('/opt/homebrew/Cellar/starship/1.21.1/bin/starship', false)).toBe('homebrew');
    expect(installKind('/usr/local/Cellar/starship/1.21.1/bin/starship', false)).toBe('homebrew');
    expect(installKind('/usr/bin/starship', true)).toBe('pacman');
    expect(installKind('/usr/bin/starship', false)).toBe('other');
    expect(installKind('/usr/local/bin/starship', false)).toBe('release');
    expect(installKind('/home/me/.cargo/bin/starship', false)).toBe('other');
  });

  it('reads and writes the preset marker', () => {
    const contents = withPresetMarker('"$schema" = "x"\n', 'tokyo-night');
    expect(contents.split('\n')[0]).toBe('# Starship preset: tokyo-night (written by Codify)');
    expect(readPreset(contents)).toBe('tokyo-night');
    expect(readPreset('# my own config\nadd_newline = false\n')).toBeNull();
    expect(stripPresetMarker(contents)).toBe('"$schema" = "x"\n');

    // Writing another preset replaces the marker
    expect(readPreset(withPresetMarker(contents, 'pastel-powerline'))).toBe('pastel-powerline');
  });

  it('compares only the keys the config lists', () => {
    const current = parseStarshipToml('add_newline = false\nformat = "$all"\n\n[aws]\ndisabled = true\nsymbol = "A "\n');
    expect(pickSettings(current, { aws: { disabled: true } })).toEqual({ aws: { disabled: true } });
    expect(pickSettings(current, { add_newline: true, git_branch: { disabled: true } })).toEqual({ add_newline: false });
  });

  it('merges tables and keeps the keys of a module', () => {
    const merged = mergeSettings(
      { aws: { symbol: 'A ', format: 'x' }, add_newline: true },
      { aws: { disabled: true }, add_newline: false, character: { success_symbol: '>' } },
    );
    expect(merged).toEqual({
      add_newline: false,
      aws: { symbol: 'A ', format: 'x', disabled: true },
      character: { success_symbol: '>' },
    });
  });

  it('removes leaves and the tables left empty', () => {
    const removed = removeSettings(
      { aws: { disabled: true }, gcloud: { disabled: true, symbol: 'G' }, add_newline: false },
      { aws: { disabled: true }, gcloud: { disabled: true }, add_newline: false },
    );
    expect(removed).toEqual({ gcloud: { symbol: 'G' } });
  });

  it('finds the settings a modify drops', () => {
    expect(droppedSettings(
      { add_newline: false, aws: { disabled: true, symbol: 'A' } },
      { aws: { disabled: true } },
    )).toEqual({ add_newline: false, aws: { symbol: 'A' } });
    expect(droppedSettings({ aws: { disabled: true } }, { aws: { disabled: false } })).toEqual({});
  });

  it('writes TOML that Starship can read back, with the marker first', () => {
    const toml = stringifyStarshipToml({ add_newline: false, aws: { disabled: true } }, 'tokyo-night');
    expect(readPreset(toml)).toBe('tokyo-night');
    expect(parseStarshipToml(stripPresetMarker(toml))).toEqual({ add_newline: false, aws: { disabled: true } });
    expect(stringifyStarshipToml({}, null)).toBe('');
  });
});
