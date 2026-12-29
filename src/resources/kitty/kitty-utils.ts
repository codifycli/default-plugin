import path from 'node:path';

export const BLOCK_START = '# >>> codify kitty >>>';
export const BLOCK_END = '# <<< codify kitty <<<';
const EXTRA_MARKER = '# extraConfig';
const THEME_COMMENT = '# theme: ';

/** The file the theme is dumped into, next to kitty.conf, and included from Codify's block */
export const THEME_FILE = 'codify-theme.conf';

export const INSTALLER_URL = 'https://sw.kovidgoyal.net/kitty/installer.sh';

/** Where kitty's installer puts the app on Linux, and where Codify links its two commands */
export const LINUX_APP_DIR = '.local/kitty.app';
export const LINUX_BIN_DIR = '/usr/local/bin';
export const LINUX_COMMANDS = ['kitty', 'kitten'] as const;
export const DESKTOP_FILES = ['kitty.desktop', 'kitty-open.desktop'] as const;

export const MACOS_APP_PATHS = ['/Applications/kitty.app'];

/** kitty.conf option names: lowercase words joined by underscores (font_size, background_opacity) */
export const SETTING_KEY_REGEX = /^[a-z][\d_a-z]*$/;

/** One line of kitty.conf: no line breaks */
export const SINGLE_LINE_REGEX = /^[^\n\r]*$/;

/** A theme name as kitten themes lists it (Catppuccin-Mocha, Tokyo Night Storm, Gruvbox Dark) */
export const THEME_REGEX = /^[\w ()+.-]+$/;

/**
 * Options kitty reads more than once (each `map` line adds a shortcut), or that have their own parameter. A key -> value
 * object can hold each of them only once, so they go in extraConfig.
 */
export const REPEATABLE_OR_OWN_KEYS = new Set([
  'action_alias',
  'env',
  'envinclude',
  'font_family',
  'font_features',
  'font_size',
  'globinclude',
  'include',
  'kitten_alias',
  'map',
  'modify_font',
  'mouse_map',
  'narrow_symbols',
  'remote_control_password',
  'symbol_map',
  'watcher',
]);

export interface KittySettings {
  extraConfig?: string;
  fontFamily?: string;
  fontSize?: number;
  settings?: Record<string, string>;
  theme?: string;
}

/**
 * The kitty.conf kitty reads: in $KITTY_CONFIG_DIRECTORY, else $XDG_CONFIG_HOME/kitty or ~/.config/kitty, else on
 * macOS ~/Library/Preferences/kitty when only that one has a kitty.conf. A new file goes in the XDG folder.
 */
export function configPath(
  home: string,
  exists: (file: string) => boolean,
  env: { KITTY_CONFIG_DIRECTORY?: string; XDG_CONFIG_HOME?: string },
  isMacOS: boolean,
): string {
  if (env.KITTY_CONFIG_DIRECTORY) {
    return path.join(env.KITTY_CONFIG_DIRECTORY, 'kitty.conf');
  }

  const xdg = path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'kitty', 'kitty.conf');
  const dotConfig = path.join(home, '.config', 'kitty', 'kitty.conf');
  const candidates = [xdg, dotConfig];
  if (isMacOS) {
    candidates.push(path.join(home, 'Library', 'Preferences', 'kitty', 'kitty.conf'));
  }

  return candidates.find((file) => exists(file)) ?? xdg;
}

/** Codify's block in kitty.conf */
export function renderBlock(settings: KittySettings): string {
  const lines = [BLOCK_START];
  if (settings.theme) {
    lines.push(`${THEME_COMMENT}${settings.theme}`, `include ${THEME_FILE}`);
  }

  if (settings.fontFamily) {
    lines.push(`font_family ${settings.fontFamily}`);
  }

  if (settings.fontSize !== undefined) {
    lines.push(`font_size ${settings.fontSize}`);
  }

  for (const [key, value] of Object.entries(settings.settings ?? {})) {
    lines.push(`${key} ${value}`);
  }

  if (settings.extraConfig?.trim()) {
    lines.push(EXTRA_MARKER, ...settings.extraConfig.trim().split(/\r?\n/));
  }

  lines.push(BLOCK_END);
  return lines.join('\n');
}

export function findBlock(contents: string): null | { body: string[]; end: number; start: number } {
  const lines = contents.split('\n');
  const start = lines.findIndex((l) => l.trim() === BLOCK_START);
  const end = lines.findIndex((l, i) => i > start && l.trim() === BLOCK_END);
  if (start === -1 || end === -1) {
    return null;
  }

  return { body: lines.slice(start + 1, end), end, start };
}

/** Reads back what Codify's block sets */
export function parseBlock(contents: string): KittySettings {
  const block = findBlock(contents);
  if (!block) {
    return {};
  }

  const result: KittySettings = {};
  const settings: Record<string, string> = {};
  const extra: string[] = [];
  let inExtra = false;

  for (const line of block.body) {
    if (inExtra) {
      extra.push(line);
      continue;
    }

    if (line === EXTRA_MARKER) {
      inExtra = true;
      continue;
    }

    if (line.startsWith(THEME_COMMENT)) {
      result.theme = line.slice(THEME_COMMENT.length);
      continue;
    }

    const match = /^(\w+)\s+(.*)$/.exec(line);
    if (!match) {
      continue;
    }

    const [, key, value] = match;
    if (key === 'include' && value === THEME_FILE) continue;
    if (key === 'font_family') result.fontFamily = value;
    else if (key === 'font_size') result.fontSize = Number(value);
    else settings[key] = value;
  }

  if (Object.keys(settings).length > 0) {
    result.settings = settings;
  }

  if (extra.length > 0) {
    result.extraConfig = extra.join('\n');
  }

  return result;
}

/**
 * kitty.conf with Codify's block replaced by `block`, or removed when null. A new block goes at the end of the file:
 * kitty uses the last value it reads for an option.
 */
export function replaceBlock(contents: string, block: null | string): string {
  const existing = findBlock(contents);
  if (existing) {
    const lines = contents.split('\n');
    lines.splice(existing.start, existing.end - existing.start + 1, ...(block ? [block] : []));
    return lines.join('\n').replaceAll(/\n{3,}/g, '\n\n');
  }

  if (!block) {
    return contents;
  }

  const trimmed = contents.replace(/\s+$/, '');
  return trimmed ? `${trimmed}\n\n${block}\n` : `${block}\n`;
}

export function isOnlyBlock(contents: string): boolean {
  return replaceBlock(contents, null).trim() === '';
}

/** kitty's .desktop files point at the app inside ~/.local/kitty.app, the way kitty's install docs edit them */
export function fixDesktopFile(contents: string, appDir: string): string {
  return contents
    .replaceAll(/^Icon=kitty$/gm, `Icon=${appDir}/share/icons/hicolor/256x256/apps/kitty.png`)
    .replaceAll(/^(Try)?Exec=kitty\b/gm, (_match, tryExec: string | undefined) => `${tryExec ?? ''}Exec=${appDir}/bin/kitty`);
}

/** Whether a kitty binary (its real path) is the one kitty's installer put in ~/.local/kitty.app */
export function isInstallerKitty(realPath: string, home: string): boolean {
  return realPath.startsWith(path.join(home, LINUX_APP_DIR) + '/');
}
