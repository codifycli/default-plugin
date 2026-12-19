import { describe, expect, it } from 'vitest';

import {
  BLOCK_END,
  BLOCK_START,
  PLUGIN_REGEX,
  PREFIX_REGEX,
  configPath,
  isOnlyBlock,
  parseBlock,
  pluginFolder,
  pluginsDir,
  renderBlock,
  replaceBlock,
  tildePath,
} from './tmux-utils.js';

describe('tmux utils', () => {
  it('renders the settings and reads them back', () => {
    const settings = {
      prefix: 'C-a',
      mouse: true,
      baseIndex: 1,
      historyLimit: 50_000,
      viMode: false,
      extraConfig: 'set -g default-terminal "tmux-256color"\nset -g renumber-windows on',
      plugins: ['tmux-plugins/tmux-sensible', 'tmux-plugins/tmux-resurrect'],
    };

    const block = renderBlock(settings);
    expect(block).toContain('set -g prefix C-a\nunbind C-b\nbind C-a send-prefix');
    expect(block).toContain('set -g mouse on');
    expect(block).toContain('setw -g pane-base-index 1');
    expect(block).toContain('setw -g mode-keys emacs');
    expect(block).toContain("set -g @plugin 'tmux-plugins/tpm'");
    // TPM's run line is the last line before the end marker
    expect(block.split('\n').at(-2)).toBe("run '~/.tmux/plugins/tpm/tpm'");

    expect(parseBlock(`set -g status off\n\n${block}\n`)).toEqual(settings);
  });

  it('only writes what is set', () => {
    expect(renderBlock({ mouse: false })).toBe(`${BLOCK_START}\nset -g mouse off\n${BLOCK_END}`);
    expect(parseBlock(renderBlock({ mouse: false }))).toEqual({ mouse: false });
    expect(parseBlock(renderBlock({}))).toEqual({});
    expect(renderBlock({ plugins: ['a/b'] }, '~/.config/tmux/plugins/tpm/tpm')).toContain("run '~/.config/tmux/plugins/tpm/tpm'");
  });

  it('ignores lines outside its block', () => {
    expect(parseBlock('set -g mouse on\nset -g prefix C-a\n')).toEqual({});
  });

  it('adds, replaces and removes the block', () => {
    const own = 'set -g status-style bg=blue\n';
    const added = replaceBlock(own, renderBlock({ mouse: true }));
    expect(added).toBe(`set -g status-style bg=blue\n\n${BLOCK_START}\nset -g mouse on\n${BLOCK_END}\n`);

    const replaced = replaceBlock(added, renderBlock({ mouse: false }));
    expect(replaced).toContain('set -g mouse off');
    expect(replaced).not.toContain('set -g mouse on');
    expect(replaced.match(/>>> codify tmux/g)).toHaveLength(1);

    const removed = replaceBlock(replaced, null);
    expect(removed.trim()).toBe('set -g status-style bg=blue');
    expect(isOnlyBlock(removed)).toBe(false);
    expect(isOnlyBlock(replaceBlock('', renderBlock({ mouse: true })))).toBe(true);
    expect(replaceBlock(own, null)).toBe(own);
  });

  it('finds the config file tmux reads', () => {
    const home = '/home/ada';
    expect(configPath(home, () => false)).toBe('/home/ada/.tmux.conf');
    expect(configPath(home, (f) => f === '/home/ada/.config/tmux/tmux.conf')).toBe('/home/ada/.config/tmux/tmux.conf');
    expect(configPath(home, () => true)).toBe('/home/ada/.tmux.conf');
    expect(configPath(home, (f) => f === '/x/tmux/tmux.conf', '/x')).toBe('/x/tmux/tmux.conf');
  });

  it('finds where TPM keeps plugins', () => {
    expect(pluginsDir('/home/ada', '/home/ada/.tmux.conf')).toBe('/home/ada/.tmux/plugins');
    expect(pluginsDir('/home/ada', '/home/ada/.config/tmux/tmux.conf')).toBe('/home/ada/.config/tmux/plugins');
    expect(tildePath('/home/ada', '/home/ada/.tmux/plugins/tpm/tpm')).toBe('~/.tmux/plugins/tpm/tpm');
    expect(pluginFolder('tmux-plugins/tmux-resurrect')).toBe('tmux-resurrect');
    expect(pluginFolder('catppuccin/tmux#v2.1.3')).toBe('tmux');
  });

  it('validates prefixes and plugin names', () => {
    for (const prefix of ['C-a', 'C-Space', 'M-a', 'C-\\', 'C-b']) {
      expect(PREFIX_REGEX.test(prefix), prefix).toBe(true);
    }

    for (const prefix of ['a', 'C-a; run x', 'Ctrl-a', 'C-']) {
      expect(PREFIX_REGEX.test(prefix), prefix).toBe(false);
    }

    expect(PLUGIN_REGEX.test('tmux-plugins/tmux-sensible')).toBe(true);
    expect(PLUGIN_REGEX.test('catppuccin/tmux#v2.1.3')).toBe(true);
    expect(PLUGIN_REGEX.test("a/b'; run x")).toBe(false);
    expect(PLUGIN_REGEX.test('just-a-name')).toBe(false);
  });
});
