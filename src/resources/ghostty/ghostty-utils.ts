import path from 'node:path';

export const BLOCK_START = '# >>> codify ghostty >>>';
export const BLOCK_END = '# <<< codify ghostty <<<';
const EXTRA_MARKER = '# extraConfig';

export const MACOS_APP_PATHS = ['/Applications/Ghostty.app'];

/** The snap installs here; /snap/bin isn't always on PATH in the shell Codify runs */
export const SNAP_BINARY = '/snap/bin/ghostty';

/** The community COPR that Ghostty's install page points Fedora users to */
export const FEDORA_COPR = 'scottames/ghostty';

/** Ghostty option names: lowercase words joined by dashes (font-size, background-opacity, window-padding-x) */
export const SETTING_KEY_REGEX = /^[a-z][\da-z-]*$/;

/** One line of the config file: no line breaks */
export const SINGLE_LINE_REGEX = /^[^\n\r]*$/;

/**
 * Options Ghostty reads more than once (each `keybind` line adds a shortcut, each `font-family` adds a fallback), or that
 * have their own parameter. A key -> value object can hold each of them only once, so they go in extraConfig.
 */
export const REPEATABLE_OR_OWN_KEYS = new Set([
  'config-file',
  'custom-shader',
  'env',
  'font-codepoint-map',
  'font-family',
  'font-family-bold',
  'font-family-bold-italic',
  'font-family-italic',
  'font-feature',
  'font-size',
  'font-variation',
  'font-variation-bold',
  'font-variation-bold-italic',
  'font-variation-italic',
  'keybind',
  'palette',
  'theme',
]);

export interface GhosttySettings {
  extraConfig?: string;
  fontFamily?: string;
  fontSize?: number;
  settings?: Record<string, string>;
  theme?: string;
}

/**
 * The config files Ghostty reads, in the order Codify looks for an existing one: `config.ghostty` (the name since 1.2)
 * and `config` in $XDG_CONFIG_HOME/ghostty or ~/.config/ghostty, and on macOS in
 * ~/Library/Application Support/com.mitchellh.ghostty. A new file is `config` in the XDG folder, which every version reads.
 */
export function configPath(
  home: string,
  exists: (file: string) => boolean,
  env: { XDG_CONFIG_HOME?: string },
  isMacOS: boolean,
): string {
  const dirs = [path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'ghostty')];
  const dotConfig = path.join(home, '.config', 'ghostty');
  if (!dirs.includes(dotConfig)) {
    dirs.push(dotConfig);
  }

  if (isMacOS) {
    dirs.push(path.join(home, 'Library', 'Application Support', 'com.mitchellh.ghostty'));
  }

  const candidates = dirs.flatMap((dir) => [path.join(dir, 'config.ghostty'), path.join(dir, 'config')]);
  return candidates.find((file) => exists(file)) ?? path.join(dirs[0], 'config');
}

/** Codify's block in the config file */
export function renderBlock(settings: GhosttySettings): string {
  const lines = [BLOCK_START];
  if (settings.theme) {
    lines.push(`theme = ${settings.theme}`);
  }

  if (settings.fontFamily) {
    lines.push(`font-family = ${quoteIfNeeded(settings.fontFamily)}`);
  }

  if (settings.fontSize !== undefined) {
    lines.push(`font-size = ${settings.fontSize}`);
  }

  for (const [key, value] of Object.entries(settings.settings ?? {})) {
    lines.push(`${key} = ${value}`);
  }

  if (settings.extraConfig?.trim()) {
    lines.push(EXTRA_MARKER, ...settings.extraConfig.trim().split(/\r?\n/));
  }

  lines.push(BLOCK_END);
  return lines.join('\n');
}

/** Ghostty takes a value with spaces as is, but quotes make the font name unambiguous */
function quoteIfNeeded(value: string): string {
  return /^".*"$/.test(value) ? value : `"${value}"`;
}

function unquote(value: string): string {
  return /^".*"$/.test(value) ? value.slice(1, -1) : value;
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
export function parseBlock(contents: string): GhosttySettings {
  const block = findBlock(contents);
  if (!block) {
    return {};
  }

  const result: GhosttySettings = {};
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

    const match = /^([\da-z-]+)\s*=\s*(.*)$/.exec(line);
    if (!match) {
      continue;
    }

    const [, key, value] = match;
    if (key === 'theme') result.theme = value;
    else if (key === 'font-family') result.fontFamily = unquote(value);
    else if (key === 'font-size') result.fontSize = Number(value);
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
 * The config with Codify's block replaced by `block`, or removed when null. A new block goes at the end of the file:
 * Ghostty uses the last value it reads for an option.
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

/** Whether `apt-cache policy ghostty` found a package to install (Ubuntu 26.04 and newer have one) */
export function hasAptCandidate(policyOutput: string): boolean {
  const match = /Candidate:\s*(\S+)/.exec(policyOutput);
  return Boolean(match && match[1] !== '(none)');
}
