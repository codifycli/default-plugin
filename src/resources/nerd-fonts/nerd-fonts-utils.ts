import os from 'node:os';
import path from 'node:path';

/** Names of the release archives on GitHub: JetBrainsMono, FiraCode, Go-Mono, iA-Writer, 0xProto... */
export const FONT_NAME_REGEX = /^[A-Za-z0-9][A-Za-z0-9-]*$/;

const RELEASE_URL = 'https://github.com/ryanoasis/nerd-fonts/releases/latest/download';

export function fontDownloadUrl(font: string): string {
  return `${RELEASE_URL}/${font}.zip`;
}

function dataHome(env: NodeJS.ProcessEnv, home: string): string {
  return env.XDG_DATA_HOME?.trim() ? env.XDG_DATA_HOME : path.join(home, '.local', 'share');
}

/**
 * Where a font's files go. macOS loads fonts from ~/Library/Fonts itself, so the files go straight in there. On Linux,
 * fontconfig searches ~/.local/share/fonts and its subfolders, so each font gets a folder of its own.
 */
export function fontDirectory(font: string, isMacOS: boolean, env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  return isMacOS
    ? path.join(home, 'Library', 'Fonts')
    : path.join(dataHome(env, home), 'fonts', 'NerdFonts', font);
}

/** Where Codify keeps the list of files it installed for each font, so it can find and remove them again */
export function recordsDirectory(isMacOS: boolean, env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  return isMacOS
    ? path.join(home, 'Library', 'Application Support', 'Codify', 'nerd-fonts')
    : path.join(dataHome(env, home), 'codify', 'nerd-fonts');
}

export function isFontFile(file: string): boolean {
  return /\.(?:ttf|otf)$/i.test(file);
}

export function sameFont(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/**
 * What Codify did for one font. `installed` files were copied by Codify and are removed with the font. `existing`
 * files were already there (from a Homebrew cask or a copy made by hand) and are left alone.
 */
export interface FontRecord {
  font: string;
  installed: string[];
  existing: string[];
}

export function parseRecord(contents: string): FontRecord | null {
  try {
    const parsed = JSON.parse(contents);
    if (typeof parsed?.font !== 'string' || !Array.isArray(parsed.installed)) {
      return null;
    }

    return {
      font: parsed.font,
      installed: parsed.installed.filter((f: unknown): f is string => typeof f === 'string'),
      existing: Array.isArray(parsed.existing) ? parsed.existing.filter((f: unknown): f is string => typeof f === 'string') : [],
    };
  } catch {
    return null;
  }
}

export function stringifyRecord(record: FontRecord): string {
  return `${JSON.stringify(record, null, 2)}\n`;
}
