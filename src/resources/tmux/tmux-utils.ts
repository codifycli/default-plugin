import path from 'node:path';

export const BLOCK_START = '# >>> codify tmux >>>';
export const BLOCK_END = '# <<< codify tmux <<<';
const EXTRA_MARKER = '# extraConfig';
const PLUGINS_MARKER = '# plugins';

export const TPM_REPO = 'https://github.com/tmux-plugins/tpm';

/** A plugin as TPM reads it from `set -g @plugin '...'`: owner/repo, optionally with #branch */
export const PLUGIN_REGEX = /^[\w.-]+\/[\w.-]+(#[\w./-]+)?$/;

/** tmux key names: C-a, C-Space, M-a, C-b... */
export const PREFIX_REGEX = /^(?:[CMS]-){1,3}(?:[\w\\/[\];',.`=-]|Space|Tab|Escape|Enter|F\d{1,2})$/;

export interface TmuxSettings {
  prefix?: string;
  mouse?: boolean;
  baseIndex?: number;
  historyLimit?: number;
  viMode?: boolean;
  extraConfig?: string;
  plugins?: string[];
}

/**
 * The config file tmux reads: ~/.tmux.conf, or ~/.config/tmux/tmux.conf (tmux 3.1+) when only that one exists.
 * TPM looks in the same two places, in the opposite order, so a machine with both is left on ~/.tmux.conf.
 */
export function configPath(home: string, exists: (file: string) => boolean, xdgConfigHome?: string): string {
  const legacy = path.join(home, '.tmux.conf');
  const xdg = path.join(xdgConfigHome || path.join(home, '.config'), 'tmux', 'tmux.conf');
  return !exists(legacy) && exists(xdg) ? xdg : legacy;
}

/** Where TPM keeps plugins for a config file: next to the XDG config, else ~/.tmux/plugins */
export function pluginsDir(home: string, config: string): string {
  return path.basename(config) === 'tmux.conf' && path.basename(path.dirname(config)) === 'tmux'
    ? path.join(path.dirname(config), 'plugins')
    : path.join(home, '.tmux', 'plugins');
}

/** A path under the home folder written with ~, the way TPM's README writes it in tmux.conf */
export function tildePath(home: string, file: string): string {
  return file.startsWith(`${home}/`) ? `~${file.slice(home.length)}` : file;
}

/** The folder TPM clones a plugin into: the repository's name ("tmux-plugins/tmux-resurrect#v4" -> tmux-resurrect) */
export function pluginFolder(plugin: string): string {
  return plugin.split('#')[0].split('/').at(-1)!.replace(/\.git$/, '');
}

/** The lines of Codify's block in the tmux config */
export function renderBlock(settings: TmuxSettings, tpmScript = '~/.tmux/plugins/tpm/tpm'): string {
  const lines = [BLOCK_START];
  if (settings.prefix) {
    lines.push(`set -g prefix ${settings.prefix}`, 'unbind C-b', `bind ${settings.prefix} send-prefix`);
  }

  if (settings.mouse !== undefined) {
    lines.push(`set -g mouse ${settings.mouse ? 'on' : 'off'}`);
  }

  if (settings.baseIndex !== undefined) {
    lines.push(`set -g base-index ${settings.baseIndex}`, `setw -g pane-base-index ${settings.baseIndex}`);
  }

  if (settings.historyLimit !== undefined) {
    lines.push(`set -g history-limit ${settings.historyLimit}`);
  }

  if (settings.viMode !== undefined) {
    lines.push(`setw -g mode-keys ${settings.viMode ? 'vi' : 'emacs'}`);
  }

  if (settings.extraConfig?.trim()) {
    lines.push(EXTRA_MARKER, ...settings.extraConfig.trim().split(/\r?\n/));
  }

  if (settings.plugins && settings.plugins.length > 0) {
    lines.push(PLUGINS_MARKER, "set -g @plugin 'tmux-plugins/tpm'");
    for (const plugin of settings.plugins) {
      lines.push(`set -g @plugin '${plugin}'`);
    }

    // TPM's README: keep this line at the very bottom of tmux.conf
    lines.push(`run '${tpmScript}'`);
  }

  lines.push(BLOCK_END);
  return lines.join('\n');
}

/** Codify's block in a config file, or null when there is none */
export function findBlock(contents: string): null | { start: number; end: number; body: string[] } {
  const lines = contents.split('\n');
  const start = lines.findIndex((l) => l.trim() === BLOCK_START);
  const end = lines.findIndex((l, i) => i > start && l.trim() === BLOCK_END);
  if (start === -1 || end === -1) {
    return null;
  }

  return { start, end, body: lines.slice(start + 1, end) };
}

/** Reads the settings back from Codify's block (only what the block sets) */
export function parseBlock(contents: string): TmuxSettings {
  const block = findBlock(contents);
  if (!block) {
    return {};
  }

  const settings: TmuxSettings = {};
  let section: 'extra' | 'plugins' | 'settings' = 'settings';
  const extra: string[] = [];
  const plugins: string[] = [];

  for (const line of block.body) {
    if (line === EXTRA_MARKER) {
      section = 'extra';
      continue;
    }

    if (line === PLUGINS_MARKER) {
      section = 'plugins';
      continue;
    }

    if (section === 'extra') {
      extra.push(line);
      continue;
    }

    if (section === 'plugins') {
      const plugin = /^set -g @plugin '([^']+)'$/.exec(line)?.[1];
      if (plugin && plugin !== 'tmux-plugins/tpm') {
        plugins.push(plugin);
      }

      continue;
    }

    let match: null | RegExpExecArray;
    if ((match = /^set -g prefix (\S+)$/.exec(line))) settings.prefix = match[1];
    else if ((match = /^set -g mouse (on|off)$/.exec(line))) settings.mouse = match[1] === 'on';
    else if ((match = /^set -g base-index (\d+)$/.exec(line))) settings.baseIndex = Number(match[1]);
    else if ((match = /^set -g history-limit (\d+)$/.exec(line))) settings.historyLimit = Number(match[1]);
    else if ((match = /^setw -g mode-keys (vi|emacs)$/.exec(line))) settings.viMode = match[1] === 'vi';
  }

  if (extra.length > 0) {
    settings.extraConfig = extra.join('\n');
  }

  if (plugins.length > 0) {
    settings.plugins = plugins;
  }

  return settings;
}

/**
 * The config with Codify's block replaced by `block` (or removed when null). A new block goes at the end of the file,
 * since TPM's `run` line has to be the last thing tmux reads.
 */
export function replaceBlock(contents: string, block: null | string): string {
  const existing = findBlock(contents);
  const lines = contents.split('\n');
  if (existing) {
    lines.splice(existing.start, existing.end - existing.start + 1, ...(block ? [block] : []));
    return lines.join('\n').replaceAll(/\n{3,}/g, '\n\n');
  }

  if (!block) {
    return contents;
  }

  const trimmed = contents.replace(/\s+$/, '');
  return trimmed ? `${trimmed}\n\n${block}\n` : `${block}\n`;
}

/** Whether anything other than Codify's block is left in the file (to decide whether to delete it on destroy) */
export function isOnlyBlock(contents: string): boolean {
  return replaceBlock(contents, null).trim() === '';
}
