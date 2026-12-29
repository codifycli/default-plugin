import { describe, expect, it } from 'vitest';

import {
  BLOCK_END,
  BLOCK_START,
  configPath,
  hasAptCandidate,
  isOnlyBlock,
  parseBlock,
  renderBlock,
  replaceBlock,
} from './ghostty-utils.js';

describe('ghostty utils', () => {
  it('renders and parses the block', () => {
    const settings = {
      theme: 'light:Rose Pine Dawn,dark:Rose Pine',
      fontFamily: 'JetBrainsMono Nerd Font',
      fontSize: 13,
      settings: { 'window-padding-x': '8', 'cursor-style': 'bar' },
      extraConfig: 'keybind = ctrl+shift+t=new_tab\nkeybind = global:cmd+grave_accent=toggle_quick_terminal',
    };

    const block = renderBlock(settings);
    expect(block).toBe([
      BLOCK_START,
      'theme = light:Rose Pine Dawn,dark:Rose Pine',
      'font-family = "JetBrainsMono Nerd Font"',
      'font-size = 13',
      'window-padding-x = 8',
      'cursor-style = bar',
      '# extraConfig',
      'keybind = ctrl+shift+t=new_tab',
      'keybind = global:cmd+grave_accent=toggle_quick_terminal',
      BLOCK_END,
    ].join('\n'));

    expect(parseBlock(`font-size = 20\n\n${block}\n`)).toEqual(settings);
  });

  it('parses nothing without a block', () => {
    expect(parseBlock('font-size = 20\n')).toEqual({});
  });

  it('appends, replaces and removes the block, keeping the user\'s lines', () => {
    const own = '# my settings\nfont-size = 20\n';
    const first = replaceBlock(own, renderBlock({ fontSize: 14 }));
    expect(first).toBe(`# my settings\nfont-size = 20\n\n${BLOCK_START}\nfont-size = 14\n${BLOCK_END}\n`);

    const second = replaceBlock(first, renderBlock({ fontSize: 16 }));
    expect(second).toContain('font-size = 16');
    expect(second).not.toContain('font-size = 14');
    expect(second.match(/>>> codify ghostty/g)).toHaveLength(1);

    const removed = replaceBlock(second, null);
    expect(removed.trim()).toBe('# my settings\nfont-size = 20');
    expect(isOnlyBlock(second)).toBe(false);
    expect(isOnlyBlock(renderBlock({ fontSize: 16 }))).toBe(true);
  });

  it('finds the config file Ghostty reads', () => {
    const home = '/home/ada';
    const none = () => false;
    expect(configPath(home, none, {}, false)).toBe('/home/ada/.config/ghostty/config');
    expect(configPath(home, none, { XDG_CONFIG_HOME: '/xdg' }, false)).toBe('/xdg/ghostty/config');

    const newName = (f: string) => f === '/home/ada/.config/ghostty/config.ghostty';
    expect(configPath(home, newName, {}, false)).toBe('/home/ada/.config/ghostty/config.ghostty');

    const appSupport = '/home/ada/Library/Application Support/com.mitchellh.ghostty/config';
    expect(configPath(home, (f) => f === appSupport, {}, true)).toBe(appSupport);
    expect(configPath(home, (f) => f === appSupport, {}, false)).toBe('/home/ada/.config/ghostty/config');
  });

  it('reads apt-cache policy', () => {
    expect(hasAptCandidate('ghostty:\n  Installed: (none)\n  Candidate: 1.3.0-1\n')).toBe(true);
    expect(hasAptCandidate('ghostty:\n  Installed: (none)\n  Candidate: (none)\n')).toBe(false);
    expect(hasAptCandidate('')).toBe(false);
  });
});
