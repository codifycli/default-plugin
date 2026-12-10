import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { isSameRepo, normalizeGitUrl } from './custom-repos-parameter.js';
import {
  addBlock,
  addPlugin,
  expandPath,
  ohMyZshBlock,
  ohMyZshDirs,
  parseZshrc,
  removeOhMyZsh,
  P10K_WIZARD_GUARD,
  removePlugin,
  setPlugins,
  setTheme,
  setUpdateMode,
  syncP10kWizardGuard,
} from './zshrc.js';

// Trimmed down version of the .zshrc the official installer writes
const INSTALLER_ZSHRC = `# If you come from bash you might have to change your $PATH.
# export PATH=$HOME/bin:$HOME/.local/bin:/usr/local/bin:$PATH

# Path to your Oh My Zsh installation.
export ZSH="$HOME/.oh-my-zsh"

# See https://github.com/ohmyzsh/ohmyzsh/wiki/Themes
ZSH_THEME="robbyrussell"

# Uncomment one of the following lines to change the auto-update behavior
# zstyle ':omz:update' mode disabled  # disable automatic updates
zstyle ':omz:update' mode reminder  # just remind me to update when it's time

# Which plugins would you like to load?
# Example format: plugins=(rails git textmate ruby lighthouse)
plugins=(git)

source $ZSH/oh-my-zsh.sh

alias ll="ls -la"
`;

describe('parseZshrc', () => {
  it('reads the lines of the installer\'s .zshrc, ignoring comments', () => {
    expect(parseZshrc(INSTALLER_ZSHRC)).toEqual({
      plugins: ['git'],
      sourced: true,
      theme: 'robbyrussell',
      updateMode: 'reminder',
      zsh: '$HOME/.oh-my-zsh',
      zshCustom: undefined,
    });
  });

  it('reads multi-line plugin lists with comments', () => {
    const content = `plugins=(
  git
  docker # containers
  'z'
)
source $ZSH/oh-my-zsh.sh`;
    expect(parseZshrc(content).plugins).toEqual(['git', 'docker', 'z']);
  });

  it('uses the last assignment, like zsh', () => {
    const content = 'ZSH_THEME="robbyrussell"\nZSH_THEME=agnoster # later\n';
    expect(parseZshrc(content).theme).toBe('agnoster');
  });

  it('reads custom themes, ZSH_CUSTOM and quoted zstyles', () => {
    const content = `ZSH_THEME='powerlevel10k/powerlevel10k'\nZSH_CUSTOM=$ZSH/my-custom\nzstyle ":omz:update" mode auto\n`;
    expect(parseZshrc(content)).toMatchObject({
      sourced: false,
      theme: 'powerlevel10k/powerlevel10k',
      updateMode: 'auto',
      zshCustom: '$ZSH/my-custom',
    });
  });

  it('finds nothing in an empty file', () => {
    expect(parseZshrc('')).toEqual({ sourced: false });
  });

  it('recognizes the other ways of sourcing oh-my-zsh.sh', () => {
    expect(parseZshrc('. "$ZSH/oh-my-zsh.sh"').sourced).toBe(true);
    expect(parseZshrc('source ${ZSH}/oh-my-zsh.sh').sourced).toBe(true);
    expect(parseZshrc('# source $ZSH/oh-my-zsh.sh').sourced).toBe(false);
  });
});

describe('ohMyZshBlock and addBlock', () => {
  it('writes the block at the top of the file', () => {
    const block = ohMyZshBlock({ theme: 'agnoster', updateMode: 'disabled' });
    const result = addBlock('export PATH="$HOME/bin:$PATH"\n', block);

    expect(result).toBe(`# Oh My Zsh (managed by Codify)
export ZSH="$HOME/.oh-my-zsh"
ZSH_THEME="agnoster"
zstyle ':omz:update' mode disabled
plugins=()
source $ZSH/oh-my-zsh.sh
# End of Oh My Zsh

export PATH="$HOME/bin:$PATH"
`);
    expect(parseZshrc(result)).toMatchObject({ plugins: [], sourced: true, theme: 'agnoster', updateMode: 'disabled' });
  });

  it('defaults to robbyrussell and works on an empty file', () => {
    const result = addBlock('', ohMyZshBlock({}));
    expect(parseZshrc(result).theme).toBe('robbyrussell');
    expect(result.endsWith('# End of Oh My Zsh\n')).toBe(true);
  });
});

describe('editing', () => {
  it('replaces the theme in place', () => {
    const result = setTheme(INSTALLER_ZSHRC, 'agnoster');
    expect(result).toBe(INSTALLER_ZSHRC.replace('ZSH_THEME="robbyrussell"', 'ZSH_THEME="agnoster"'));
  });

  it('inserts missing settings before the source line', () => {
    const content = 'export ZSH="$HOME/.oh-my-zsh"\nsource $ZSH/oh-my-zsh.sh\nalias x=y\n';
    const result = setUpdateMode(setTheme(content, 'agnoster'), 'auto');
    expect(result).toBe('export ZSH="$HOME/.oh-my-zsh"\nZSH_THEME="agnoster"\nzstyle \':omz:update\' mode auto\nsource $ZSH/oh-my-zsh.sh\nalias x=y\n');
  });

  it('replaces the update mode without touching the commented example', () => {
    const result = setUpdateMode(INSTALLER_ZSHRC, 'disabled');
    expect(result).toContain("# zstyle ':omz:update' mode disabled  # disable automatic updates");
    expect(result).toContain("zstyle ':omz:update' mode disabled\n");
    expect(parseZshrc(result).updateMode).toBe('disabled');
  });

  it('rewrites a multi-line plugin list on one line', () => {
    const content = 'plugins=(\n  git\n  docker\n)\nsource $ZSH/oh-my-zsh.sh\n';
    expect(setPlugins(content, ['git', 'z', 'git'])).toBe('plugins=(git z)\nsource $ZSH/oh-my-zsh.sh\n');
  });

  it('adds plugins before the custom ones, and custom ones at the end', () => {
    let content = 'plugins=(git zsh-syntax-highlighting)\n';
    content = addPlugin(content, 'docker', ['zsh-autosuggestions', 'zsh-syntax-highlighting']);
    expect(parseZshrc(content).plugins).toEqual(['git', 'docker', 'zsh-syntax-highlighting']);

    content = addPlugin(content, 'zsh-autosuggestions');
    expect(parseZshrc(content).plugins).toEqual(['git', 'docker', 'zsh-syntax-highlighting', 'zsh-autosuggestions']);

    expect(addPlugin(content, 'git')).toBe(content);
  });

  it('removes plugins', () => {
    const content = 'plugins=(git docker)\n';
    expect(removePlugin(content, 'docker')).toBe('plugins=(git)\n');
    expect(removePlugin(content, 'missing')).toBe(content);
  });

  it('adds a plugin list when there is none', () => {
    expect(addPlugin('source $ZSH/oh-my-zsh.sh\n', 'git')).toBe('plugins=(git)\nsource $ZSH/oh-my-zsh.sh\n');
  });
});

describe('syncP10kWizardGuard', () => {
  it('keeps the powerlevel10k wizard out of Codify\'s shells, before the source line', () => {
    const content = addBlock('', ohMyZshBlock({ theme: 'powerlevel10k/powerlevel10k' }));
    const result = syncP10kWizardGuard(content);

    expect(result).toBe(`# Oh My Zsh (managed by Codify)
export ZSH="$HOME/.oh-my-zsh"
ZSH_THEME="powerlevel10k/powerlevel10k"
plugins=()
${P10K_WIZARD_GUARD}
source $ZSH/oh-my-zsh.sh
# End of Oh My Zsh
`);
    expect(syncP10kWizardGuard(result)).toBe(result);
  });

  it('adds it to the installer\'s .zshrc and removes it when the theme changes', () => {
    const p10k = syncP10kWizardGuard(setTheme(INSTALLER_ZSHRC, 'p10k/powerlevel10k'));
    expect(p10k).toContain(`${P10K_WIZARD_GUARD}\nsource $ZSH/oh-my-zsh.sh`);

    expect(syncP10kWizardGuard(setTheme(p10k, 'robbyrussell'))).toBe(INSTALLER_ZSHRC);
  });

  it('leaves other themes alone', () => {
    expect(syncP10kWizardGuard(INSTALLER_ZSHRC)).toBe(INSTALLER_ZSHRC);
  });
});

describe('removeOhMyZsh', () => {
  it('removes the powerlevel10k wizard line', () => {
    const content = syncP10kWizardGuard(addBlock('alias ll="ls -la"\n', ohMyZshBlock({ theme: 'powerlevel10k/powerlevel10k' })));
    expect(removeOhMyZsh(content)).toBe('alias ll="ls -la"\n');

    const installer = syncP10kWizardGuard(setTheme(INSTALLER_ZSHRC, 'powerlevel10k/powerlevel10k'));
    expect(removeOhMyZsh(installer)).not.toContain('POWERLEVEL9K');
  });

  it('removes the block Codify wrote and keeps the rest', () => {
    const content = addBlock('export PATH="$HOME/bin:$PATH"\nalias ll="ls -la"\n', ohMyZshBlock({ theme: 'agnoster' }));
    const withPlugins = addPlugin(content, 'git');
    expect(removeOhMyZsh(withPlugins)).toBe('export PATH="$HOME/bin:$PATH"\nalias ll="ls -la"\n');
  });

  it('removes the lines of the installer\'s .zshrc and keeps comments and other lines', () => {
    const result = removeOhMyZsh(INSTALLER_ZSHRC);
    expect(parseZshrc(result)).toEqual({ sourced: false });
    expect(result).toContain('alias ll="ls -la"');
    expect(result).toContain('# Which plugins would you like to load?');
    expect(result).not.toMatch(/\n{3,}/);
  });
});

describe('paths', () => {
  it('expands $HOME, ~ and $ZSH', () => {
    const home = os.homedir();
    expect(expandPath('$HOME/.oh-my-zsh')).toBe(path.join(home, '.oh-my-zsh'));
    expect(expandPath('${HOME}/omz')).toBe(path.join(home, 'omz'));
    expect(expandPath('~/omz')).toBe(path.join(home, 'omz'));
    expect(expandPath('$ZSH/custom', { ZSH: '/opt/omz' })).toBe('/opt/omz/custom');
  });

  it('uses the defaults when .zshrc doesn\'t say', () => {
    const home = os.homedir();
    expect(ohMyZshDirs({})).toEqual({
      custom: path.join(home, '.oh-my-zsh', 'custom'),
      zsh: path.join(home, '.oh-my-zsh'),
    });
    expect(ohMyZshDirs({ zsh: '/opt/omz', zshCustom: '$ZSH/mine' })).toEqual({ custom: '/opt/omz/mine', zsh: '/opt/omz' });
  });
});

describe('git URLs', () => {
  it('compares URLs in their different forms', () => {
    expect(normalizeGitUrl('https://github.com/zsh-users/zsh-autosuggestions.git')).toBe('https://github.com/zsh-users/zsh-autosuggestions');
    expect(normalizeGitUrl('git@github.com:zsh-users/zsh-autosuggestions.git')).toBe('https://github.com/zsh-users/zsh-autosuggestions');
    expect(normalizeGitUrl('https://GitHub.com/zsh-users/zsh-autosuggestions/')).toBe('https://github.com/zsh-users/zsh-autosuggestions');
  });

  it('matches repositories by name and URL', () => {
    const repo = { name: 'p10k', url: 'https://github.com/romkatv/powerlevel10k' };
    expect(isSameRepo(repo, { name: 'p10k', url: 'git@github.com:romkatv/powerlevel10k.git' })).toBe(true);
    expect(isSameRepo(repo, { name: 'other', url: repo.url })).toBe(false);
    expect(isSameRepo(repo, { name: 'p10k', url: 'https://gitlab.com/romkatv/powerlevel10k' })).toBe(false);
  });
});
