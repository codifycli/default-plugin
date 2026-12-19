import { describe, expect, it } from 'vitest';

import {
  backupPath,
  detectStarter,
  editorLine,
  editorRegex,
  installKind,
  isAtLeast,
  isDefaultEditor,
  linuxReleaseAsset,
  nvimConfigDir,
  nvimDataDirs,
  parseNvimVersion,
} from './neovim-utils.js';

describe('neovim helpers', () => {
  it('finds the config folder the way Neovim does', () => {
    expect(nvimConfigDir({}, '/home/me')).toBe('/home/me/.config/nvim');
    expect(nvimConfigDir({ XDG_CONFIG_HOME: '/xdg' }, '/home/me')).toBe('/xdg/nvim');
    expect(nvimDataDirs({}, '/home/me')).toEqual([
      '/home/me/.local/share/nvim',
      '/home/me/.local/state/nvim',
      '/home/me/.cache/nvim',
    ]);
  });

  it('recognizes the starters', () => {
    expect(detectStarter({
      initLua: '-- bootstrap lazy.nvim, LazyVim and your plugins\nrequire("config.lazy")\n',
      lazyLua: 'require("lazy").setup({ spec = { { "LazyVim/LazyVim", import = "lazyvim.plugins" } } })',
    })).toBe('lazyvim');
    expect(detectStarter({
      initLua: '-- What is Kickstart?\n-- Kickstart.nvim is *not* a distribution.\nlocal lazypath = vim.fn.stdpath "data" .. "/lazy/lazy.nvim"\nrequire("lazy").setup({})',
    })).toBe('kickstart');
    expect(detectStarter({ initLua: 'set number' })).toBeNull();
    expect(detectStarter({})).toBeNull();
  });

  it('never overwrites an older backup', () => {
    const taken = new Set(['/h/.config/nvim.bak', '/h/.config/nvim.bak.2']);
    expect(backupPath('/h/.config/nvim', (p) => taken.has(p))).toBe('/h/.config/nvim.bak.3');
    expect(backupPath('/h/.config/nvim', () => false)).toBe('/h/.config/nvim.bak');
  });

  it('parses nvim --version', () => {
    const version = parseNvimVersion('NVIM v0.11.5\nBuild type: Release\nLuaJIT 2.1.1741730670\n');
    expect(version).toEqual([0, 11, 5]);
    expect(isAtLeast(version!, '0.11.2')).toBe(true);
    expect(isAtLeast(parseNvimVersion('NVIM v0.9.5')!, '0.11.2')).toBe(false);
    expect(isAtLeast([0, 11, 2], '0.11.2')).toBe(true);
    expect(parseNvimVersion('command not found: nvim')).toBeNull();
  });

  it('picks the Linux release for the CPU', () => {
    expect(linuxReleaseAsset('x64')).toBe('nvim-linux-x86_64.tar.gz');
    expect(linuxReleaseAsset('arm64')).toBe('nvim-linux-arm64.tar.gz');
    expect(() => linuxReleaseAsset('ia32')).toThrow(/package manager/);
  });

  it('tells where nvim was installed from', () => {
    expect(installKind('/opt/homebrew/Cellar/neovim/0.11.5/bin/nvim', false)).toBe('homebrew');
    expect(installKind('/usr/bin/nvim', true)).toBe('pacman');
    expect(installKind('/usr/bin/nvim', false)).toBe('other');
    expect(installKind('/opt/nvim/bin/nvim', false)).toBe('release');
    expect(installKind('/home/me/.local/bin/nvim', false)).toBe('other');
  });

  it('reads and writes the default editor lines', () => {
    expect(editorLine('EDITOR')).toBe('export EDITOR=nvim');
    expect(isDefaultEditor('export EDITOR=nvim\n')).toBe(true);
    expect(isDefaultEditor('export EDITOR="/opt/homebrew/bin/nvim"\n')).toBe(true);
    expect(isDefaultEditor('export EDITOR=nvim\nexport EDITOR=code\n')).toBe(false);
    expect(isDefaultEditor('export EDITOR=vim')).toBe(false);
    expect(isDefaultEditor('export VISUAL=nvim', 'VISUAL')).toBe(true);
    expect(isDefaultEditor('')).toBe(false);
    expect(editorRegex('EDITOR').test('export EDITOR=code')).toBe(true);
    expect(editorRegex('EDITOR').test('# export EDITOR=code')).toBe(false);
  });
});
