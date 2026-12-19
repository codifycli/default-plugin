import os from 'node:os';
import path from 'node:path';

/**
 * Reads and edits the Oh My Zsh lines of a .zshrc. Pure functions on the file's contents, so they work on the block
 * Codify writes and on a .zshrc made by the official installer (lines anywhere in the file, multi-line plugins=(...)).
 * Like zsh, the last assignment of a variable wins, so reads and edits use the last occurrence.
 */

export const UPDATE_MODES = ['auto', 'reminder', 'disabled'] as const;
export type UpdateMode = typeof UPDATE_MODES[number];

export const DEFAULT_THEME = 'robbyrussell';
export const BLOCK_START = '# Oh My Zsh (managed by Codify)';
export const BLOCK_END = '# End of Oh My Zsh';

export interface OhMyZshLines {
  /** The value of `export ZSH=...`, as written */
  zsh?: string;
  /** The value of `ZSH_CUSTOM=...`, as written */
  zshCustom?: string;
  theme?: string;
  plugins?: string[];
  updateMode?: UpdateMode;
  /** The `source $ZSH/oh-my-zsh.sh` line exists */
  sourced: boolean;
}

const ZSH_LINE = /^[\t ]*(?:export[\t ]+)?ZSH=(.*)$/gm;
const ZSH_CUSTOM_LINE = /^[\t ]*(?:export[\t ]+)?ZSH_CUSTOM=(.*)$/gm;
const THEME_LINE = /^[\t ]*(?:export[\t ]+)?ZSH_THEME=(.*)$/gm;
// [^)]* spans lines, so the multi-line form plugins=(\n  git\n  docker\n) is matched too
const PLUGINS_LINES = /^[\t ]*plugins=\(([^)]*)\)[^\n]*$/gm;
const UPDATE_MODE_LINE = /^[\t ]*zstyle[\t ]+(["']?):omz:update\1[\t ]+mode[\t ]+(\S+)[^\n]*$/gm;
const SOURCE_LINE = /^[\t ]*(?:source|\.)[\t ]+["']?(?:\$ZSH|\$\{ZSH\})\/oh-my-zsh\.sh["']?[^\n]*$/m;
const P10K_WIZARD_GUARD_LINE = /^[\t ]*\[\[ \$TERM_PROGRAM == codify \]\] && POWERLEVEL9K_DISABLE_CONFIGURATION_WIZARD=true[^\n]*$/gm;

/**
 * powerlevel10k starts its configuration wizard at the first prompt of a shell when ~/.p10k.zsh doesn't exist yet. The
 * shells Codify runs commands in (TERM_PROGRAM=codify) can't answer it, so Codify would hang on the next run.
 */
export const P10K_WIZARD_GUARD = '[[ $TERM_PROGRAM == codify ]] && POWERLEVEL9K_DISABLE_CONFIGURATION_WIZARD=true  # Codify\'s shells can\'t answer the powerlevel10k wizard';

/** Path of the user's .zshrc (zsh reads it from $ZDOTDIR when it is set) */
export function zshrcPath(): string {
  return path.join(process.env.ZDOTDIR || os.homedir(), '.zshrc');
}

export function parseZshrc(content: string): OhMyZshLines {
  const updateMode = lastMatch(content, UPDATE_MODE_LINE)?.[2]?.replaceAll(/["']/g, '');

  return {
    plugins: parsePlugins(content),
    sourced: SOURCE_LINE.test(content),
    theme: valueOf(lastMatch(content, THEME_LINE)?.[1]),
    updateMode: UPDATE_MODES.includes(updateMode as UpdateMode) ? updateMode as UpdateMode : undefined,
    zsh: valueOf(lastMatch(content, ZSH_LINE)?.[1]),
    zshCustom: valueOf(lastMatch(content, ZSH_CUSTOM_LINE)?.[1]),
  };
}

/** The block written at the top of .zshrc when Oh My Zsh isn't set up in it yet */
export function ohMyZshBlock(options: { theme?: string; updateMode?: UpdateMode; zsh?: string }): string {
  return [
    BLOCK_START,
    `export ZSH="${options.zsh ?? '$HOME/.oh-my-zsh'}"`,
    `ZSH_THEME="${options.theme ?? DEFAULT_THEME}"`,
    ...(options.updateMode ? [updateModeLine(options.updateMode)] : []),
    'plugins=()',
    'source $ZSH/oh-my-zsh.sh',
    BLOCK_END,
  ].join('\n');
}

/** Puts the block at the top of the file, so the user's own settings further down override Oh My Zsh's */
export function addBlock(content: string, block: string): string {
  if (content.trim() === '') {
    return block + '\n';
  }

  return `${block}\n\n${content}`;
}

export function setTheme(content: string, theme: string): string {
  return replaceLastOrInsert(content, THEME_LINE, `ZSH_THEME="${theme}"`);
}

/** A powerlevel10k theme, written as "<folder>/powerlevel10k" (or "powerlevel10k" when copied into themes/) */
export function isPowerlevel10kTheme(theme: string | undefined): boolean {
  return theme !== undefined && /(?:^|\/)powerlevel10k$/.test(theme);
}

/**
 * Adds the line that keeps the powerlevel10k configuration wizard out of Codify's shells when the theme is powerlevel10k
 * (right before the source line, where p10k reads it), and removes it when the theme is something else.
 */
export function syncP10kWizardGuard(content: string): string {
  const hasGuard = new RegExp(P10K_WIZARD_GUARD_LINE.source, 'm').test(content);
  const needsGuard = isPowerlevel10kTheme(parseZshrc(content).theme);

  if (needsGuard && !hasGuard) {
    return replaceLastOrInsert(content, P10K_WIZARD_GUARD_LINE, P10K_WIZARD_GUARD);
  }

  if (!needsGuard && hasGuard) {
    return content.replaceAll(new RegExp(P10K_WIZARD_GUARD_LINE.source + '\\n?', 'gm'), '');
  }

  return content;
}

export function setUpdateMode(content: string, mode: UpdateMode): string {
  return replaceLastOrInsert(content, UPDATE_MODE_LINE, updateModeLine(mode));
}

export function setPlugins(content: string, plugins: string[]): string {
  const unique = [...new Set(plugins)];
  return replaceLastOrInsert(content, PLUGINS_LINES, `plugins=(${unique.join(' ')})`);
}

/**
 * Adds a plugin to plugins=(...). Plugins are placed before the first of `before` already in the list (the custom
 * plugins, which are added at the end because some, like zsh-syntax-highlighting, must load last).
 */
export function addPlugin(content: string, plugin: string, before: string[] = []): string {
  const plugins = parsePlugins(content) ?? [];
  if (plugins.includes(plugin)) {
    return content;
  }

  const idx = plugins.findIndex((p) => before.includes(p));
  if (idx === -1) {
    plugins.push(plugin);
  } else {
    plugins.splice(idx, 0, plugin);
  }

  return setPlugins(content, plugins);
}

export function removePlugin(content: string, plugin: string): string {
  const plugins = parsePlugins(content);
  if (!plugins?.includes(plugin)) {
    return content;
  }

  return setPlugins(content, plugins.filter((p) => p !== plugin));
}

/**
 * Removes Oh My Zsh from the file: the block Codify wrote, or else the lines that set it up (ZSH, ZSH_THEME, ZSH_CUSTOM,
 * plugins=(...), the :omz: zstyles and the source line). Everything else is kept.
 */
export function removeOhMyZsh(content: string): string {
  let result = content;

  const start = result.indexOf(BLOCK_START);
  const end = result.indexOf(BLOCK_END, start);
  if (start !== -1 && end !== -1) {
    result = result.slice(0, start) + result.slice(end + BLOCK_END.length);
  }

  result = result
    .replaceAll(ZSH_LINE, '\u0000')
    .replaceAll(ZSH_CUSTOM_LINE, '\u0000')
    .replaceAll(THEME_LINE, '\u0000')
    .replaceAll(PLUGINS_LINES, '\u0000')
    .replaceAll(/^[\t ]*zstyle[\t ]+(["']?):omz:[^\n]*$/gm, '\u0000')
    .replaceAll(P10K_WIZARD_GUARD_LINE, '\u0000')
    .replaceAll(new RegExp(SOURCE_LINE.source, 'gm'), '\u0000');

  // Drop the removed lines with their line break, then collapse the blank lines they leave behind
  return result
    .replaceAll(/\u0000\n?/g, '')
    .replaceAll(/\n{3,}/g, '\n\n')
    .replace(/^\n+/, '');
}

/** Where Oh My Zsh is installed ($ZSH) and its custom folder ($ZSH_CUSTOM), from the .zshrc lines or the defaults */
export function ohMyZshDirs(lines: Pick<OhMyZshLines, 'zsh' | 'zshCustom'>): { custom: string; zsh: string } {
  const zsh = lines.zsh ? expandPath(lines.zsh) : path.join(os.homedir(), '.oh-my-zsh');
  const custom = lines.zshCustom ? expandPath(lines.zshCustom, { ZSH: zsh }) : path.join(zsh, 'custom');
  return { custom, zsh };
}

/** Expands $HOME, ${HOME}, ~ and $ZSH in a path written in .zshrc */
export function expandPath(value: string, vars: { ZSH?: string } = {}): string {
  const home = os.homedir();
  let result = value
    .replace(/^~(?=$|\/)/, home)
    .replaceAll(/\$\{HOME\}|\$HOME\b/g, home);

  if (vars.ZSH) {
    result = result.replaceAll(/\$\{ZSH\}|\$ZSH\b/g, vars.ZSH);
  }

  return result;
}

function parsePlugins(content: string): string[] | undefined {
  const match = lastMatch(content, PLUGINS_LINES);
  if (!match) {
    return undefined;
  }

  return match[1]
    .split('\n')
    .map((line) => line.replace(/#.*$/, ''))
    .join(' ')
    .split(/\s+/)
    .map((p) => p.replaceAll(/["']/g, ''))
    .filter(Boolean);
}

function updateModeLine(mode: UpdateMode): string {
  return `zstyle ':omz:update' mode ${mode}`;
}

function lastMatch(content: string, regex: RegExp): RegExpExecArray | undefined {
  const matches = [...content.matchAll(new RegExp(regex.source, 'gm'))];
  return matches.at(-1);
}

/** The value of an assignment: quotes and a trailing comment removed */
function valueOf(raw: string | undefined): string | undefined {
  if (raw === undefined) {
    return undefined;
  }

  const trimmed = raw.trim();
  const quoted = /^(["'])(.*?)\1/.exec(trimmed);
  if (quoted) {
    return quoted[2];
  }

  return trimmed.replace(/\s+#.*$/, '').trim();
}

/**
 * Replaces the last line matching `regex` with `line`. When there is none, the line goes right before the
 * `source $ZSH/oh-my-zsh.sh` line (Oh My Zsh reads these settings when it is sourced), or at the end of the file.
 */
function replaceLastOrInsert(content: string, regex: RegExp, line: string): string {
  const match = lastMatch(content, regex);
  if (match) {
    return content.slice(0, match.index) + line + content.slice(match.index + match[0].length);
  }

  const source = SOURCE_LINE.exec(content);
  if (source) {
    return content.slice(0, source.index) + line + '\n' + content.slice(source.index);
  }

  const separator = content === '' || content.endsWith('\n') ? '' : '\n';
  return `${content}${separator}${line}\n`;
}
