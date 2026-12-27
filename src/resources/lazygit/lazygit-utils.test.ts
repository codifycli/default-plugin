import { describe, expect, it } from 'vitest';

import {
  defaultConfigDir,
  leafPaths,
  linuxReleaseAssets,
  parseConfigDir,
  parseConfigFile,
  pickSettings,
  removedPaths,
  updateConfigFile,
  versionFromTagUrl,
} from './lazygit-utils.js';

describe('lazygit utils', () => {
  it('finds the config folder the way lazygit does', () => {
    expect(defaultConfigDir('/home/ada', {}, false)).toBe('/home/ada/.config/lazygit');
    expect(defaultConfigDir('/Users/ada', {}, true)).toBe('/Users/ada/Library/Application Support/lazygit');
    expect(defaultConfigDir('/Users/ada', { XDG_CONFIG_HOME: '/Users/ada/.config' }, true)).toBe('/Users/ada/.config/lazygit');
    expect(defaultConfigDir('/home/ada', { CONFIG_DIR: '/opt/lg', XDG_CONFIG_HOME: '/x' }, false)).toBe('/opt/lg');
    expect(parseConfigDir('some warning\n/home/ada/.config/lazygit\n')).toBe('/home/ada/.config/lazygit');
    expect(parseConfigDir('')).toBeNull();
  });

  it('reads the version from the latest release redirect', () => {
    expect(versionFromTagUrl('https://github.com/jesseduffield/lazygit/releases/tag/v0.57.0')).toBe('0.57.0');
    expect(versionFromTagUrl('https://github.com/jesseduffield/lazygit/releases')).toBeNull();
    expect(versionFromTagUrl(null)).toBeNull();
  });

  it('names the Linux release archives', () => {
    expect(linuxReleaseAssets('0.57.0', 'x64')).toEqual(['lazygit_0.57.0_linux_x86_64.tar.gz', 'lazygit_0.57.0_Linux_x86_64.tar.gz']);
    expect(linuxReleaseAssets('0.57.0', 'arm64')[0]).toBe('lazygit_0.57.0_linux_arm64.tar.gz');
    expect(() => linuxReleaseAssets('0.57.0', 'ia32')).toThrow(/no Linux release/);
  });

  it('lists the leaf settings', () => {
    expect(leafPaths({ gui: { theme: { lightTheme: false }, nerdFontsVersion: '3' }, customCommands: [{ key: 'x' }] }))
      .toEqual([['gui', 'theme', 'lightTheme'], ['gui', 'nerdFontsVersion'], ['customCommands']]);
  });

  it('reads back only the settings in the config', () => {
    const file = parseConfigFile('gui:\n  nerdFontsVersion: "3"\n  showIcons: true\ngit:\n  autoFetch: false\n');
    expect(pickSettings(file, { gui: { nerdFontsVersion: '3' }, os: { editPreset: 'vscode' } }))
      .toEqual({ gui: { nerdFontsVersion: '3' } });
    expect(parseConfigFile('')).toEqual({});
    expect(parseConfigFile('# just a comment\n')).toEqual({});
  });

  it('merges settings into the file and keeps comments and other settings', () => {
    const contents = '# my lazygit config\ngui:\n  showIcons: true # icons\ngit:\n  autoFetch: false\n';
    const updated = updateConfigFile(contents, { gui: { nerdFontsVersion: '3' }, os: { editPreset: 'vscode' } });
    expect(updated).toContain('# my lazygit config');
    expect(updated).toContain('# icons');
    expect(parseConfigFile(updated)).toEqual({
      gui: { showIcons: true, nerdFontsVersion: '3' },
      git: { autoFetch: false },
      os: { editPreset: 'vscode' },
    });
  });

  it('takes out removed settings and the maps they leave empty', () => {
    const contents = 'gui:\n  nerdFontsVersion: "3"\nos:\n  editPreset: vscode\ngit:\n  autoFetch: false\n';
    const removed = removedPaths({ gui: { nerdFontsVersion: '3' } }, { gui: { nerdFontsVersion: '3' }, os: { editPreset: 'vscode' } });
    expect(removed).toEqual([['os', 'editPreset']]);
    expect(parseConfigFile(updateConfigFile(contents, {}, removed))).toEqual({ gui: { nerdFontsVersion: '3' }, git: { autoFetch: false } });
    expect(updateConfigFile('gui:\n  nerdFontsVersion: "3"\n', {}, [['gui', 'nerdFontsVersion']])).toBe('');
  });

  it('writes into an empty file', () => {
    expect(parseConfigFile(updateConfigFile('', { gui: { theme: { activeBorderColor: ['green', 'bold'] } } })))
      .toEqual({ gui: { theme: { activeBorderColor: ['green', 'bold'] } } });
  });
});
