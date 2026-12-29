import { describe, expect, it } from 'vitest';

import {
  BLOCK_END,
  BLOCK_START,
  configPath,
  fixDesktopFile,
  isInstallerKitty,
  isOnlyBlock,
  parseBlock,
  renderBlock,
  replaceBlock,
} from './kitty-utils.js';

describe('kitty utils', () => {
  const home = '/home/ada';

  it('finds the kitty.conf kitty reads', () => {
    const none = () => false;
    expect(configPath(home, none, {}, false)).toBe('/home/ada/.config/kitty/kitty.conf');
    expect(configPath(home, none, { XDG_CONFIG_HOME: '/xdg' }, false)).toBe('/xdg/kitty/kitty.conf');
    expect(configPath(home, none, { KITTY_CONFIG_DIRECTORY: '/k' }, true)).toBe('/k/kitty.conf');

    const library = '/home/ada/Library/Preferences/kitty/kitty.conf';
    expect(configPath(home, (f) => f === library, {}, true)).toBe(library);
    expect(configPath(home, (f) => f === library, {}, false)).toBe('/home/ada/.config/kitty/kitty.conf');
    // An existing ~/.config file wins over a new XDG one
    expect(configPath(home, (f) => f === '/home/ada/.config/kitty/kitty.conf', { XDG_CONFIG_HOME: '/xdg' }, false))
      .toBe('/home/ada/.config/kitty/kitty.conf');
  });

  it('renders and parses the block', () => {
    const settings = {
      theme: 'Tokyo Night',
      fontFamily: 'JetBrainsMono Nerd Font',
      fontSize: 13.5,
      settings: { background_opacity: '0.9', cursor_shape: 'beam' },
      extraConfig: 'map ctrl+shift+t new_tab_with_cwd\nmap ctrl+shift+enter new_window_with_cwd',
    };
    const block = renderBlock(settings);
    expect(block.split('\n')).toEqual([
      BLOCK_START,
      '# theme: Tokyo Night',
      'include codify-theme.conf',
      'font_family JetBrainsMono Nerd Font',
      'font_size 13.5',
      'background_opacity 0.9',
      'cursor_shape beam',
      '# extraConfig',
      'map ctrl+shift+t new_tab_with_cwd',
      'map ctrl+shift+enter new_window_with_cwd',
      BLOCK_END,
    ]);
    expect(parseBlock(`font_size 20\n\n${block}\n`)).toEqual(settings);
    expect(parseBlock('font_size 20\n')).toEqual({});
  });

  it('adds the block at the end, replaces it and removes it', () => {
    const own = '# my settings\nfont_size 20\n';
    const first = replaceBlock(own, renderBlock({ fontSize: 12 }));
    expect(first).toBe(`# my settings\nfont_size 20\n\n${BLOCK_START}\nfont_size 12\n${BLOCK_END}\n`);

    const second = replaceBlock(first, renderBlock({ fontSize: 14 }));
    expect(second.match(/codify kitty >>>/g)).toHaveLength(1);
    expect(parseBlock(second)).toEqual({ fontSize: 14 });

    expect(replaceBlock(second, null).trim()).toBe(own.trim());
    expect(isOnlyBlock(second)).toBe(false);
    expect(isOnlyBlock(replaceBlock('', renderBlock({ fontSize: 14 })))).toBe(true);
  });

  it('points the desktop files at ~/.local/kitty.app', () => {
    const appDir = '/home/ada/.local/kitty.app';
    const desktop = '[Desktop Entry]\nName=kitty\nIcon=kitty\nTryExec=kitty\nExec=kitty\n';
    expect(fixDesktopFile(desktop, appDir)).toBe(
      `[Desktop Entry]\nName=kitty\nIcon=${appDir}/share/icons/hicolor/256x256/apps/kitty.png\nTryExec=${appDir}/bin/kitty\nExec=${appDir}/bin/kitty\n`,
    );
    expect(fixDesktopFile('Exec=kitty +open %U\n', appDir)).toBe(`Exec=${appDir}/bin/kitty +open %U\n`);
  });

  it('tells the installer\'s kitty from a package', () => {
    expect(isInstallerKitty('/home/ada/.local/kitty.app/bin/kitty', home)).toBe(true);
    expect(isInstallerKitty('/usr/bin/kitty', home)).toBe(false);
  });
});
