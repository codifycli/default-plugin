import { Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export type SublimeSettings = Record<string, unknown>;

/** Sublime Text's data folder: settings, packages and sessions */
export function sublimeDataDir(): string {
  return Utils.isMacOS()
    ? path.join(os.homedir(), 'Library', 'Application Support', 'Sublime Text')
    : path.join(os.homedir(), '.config', 'sublime-text');
}

export function userPackageDir(): string {
  return path.join(sublimeDataDir(), 'Packages', 'User');
}

export function preferencesPath(): string {
  return path.join(userPackageDir(), 'Preferences.sublime-settings');
}

export function packageControlSettingsPath(): string {
  return path.join(userPackageDir(), 'Package Control.sublime-settings');
}

/** Where Package Control itself is installed (a zipped .sublime-package) */
export function packageControlPackagePath(): string {
  return path.join(sublimeDataDir(), 'Installed Packages', 'Package Control.sublime-package');
}

/**
 * Parses a .sublime-settings file. Sublime Text reads them as JSON with // and /* *\/ comments and trailing commas,
 * which JSON.parse refuses, so those are removed first. Comments inside strings are kept.
 */
export function parseSublimeJson(content: string): SublimeSettings {
  if (content.trim() === '') {
    return {};
  }

  const parsed = JSON.parse(removeTrailingCommas(removeComments(content)));
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Expected a JSON object');
  }

  return parsed as SublimeSettings;
}

/** Formats settings like Sublime Text writes them (tabs) */
export function stringifySublimeJson(settings: SublimeSettings): string {
  return JSON.stringify(settings, null, '\t') + '\n';
}

/** Reads a .sublime-settings file. Null when it doesn't exist. */
export async function readSublimeSettings(filePath: string): Promise<SublimeSettings | null> {
  let content: string;
  try {
    content = await fs.readFile(filePath, 'utf8');
  } catch {
    return null;
  }

  try {
    return parseSublimeJson(content);
  } catch (error) {
    throw new Error(`Unable to read ${filePath}: ${(error as Error).message}. Fix the file and apply again.`);
  }
}

/** Reads a .sublime-settings file, applies `edit` and writes it back */
export async function editSublimeSettings(filePath: string, edit: (settings: SublimeSettings) => void): Promise<void> {
  const settings = await readSublimeSettings(filePath) ?? {};
  edit(settings);

  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, stringifySublimeJson(settings), 'utf8');
}

function removeComments(content: string): string {
  let result = '';
  let i = 0;

  while (i < content.length) {
    const char = content[i];
    const next = content[i + 1];

    if (char === '"') {
      const end = stringEnd(content, i);
      result += content.slice(i, end);
      i = end;
    } else if (char === '/' && next === '/') {
      while (i < content.length && content[i] !== '\n') i++;
    } else if (char === '/' && next === '*') {
      const end = content.indexOf('*/', i + 2);
      i = end === -1 ? content.length : end + 2;
    } else {
      result += char;
      i++;
    }
  }

  return result;
}

function removeTrailingCommas(content: string): string {
  let result = '';
  let i = 0;

  while (i < content.length) {
    const char = content[i];

    if (char === '"') {
      const end = stringEnd(content, i);
      result += content.slice(i, end);
      i = end;
      continue;
    }

    if (char === ',') {
      let j = i + 1;
      while (j < content.length && /\s/.test(content[j])) j++;
      if (content[j] === '}' || content[j] === ']') {
        i++;
        continue;
      }
    }

    result += char;
    i++;
  }

  return result;
}

/** Index right after the string starting at `start` (a double quote) */
function stringEnd(content: string, start: number): number {
  let i = start + 1;
  while (i < content.length) {
    if (content[i] === '\\') {
      i += 2;
    } else if (content[i] === '"') {
      return i + 1;
    } else {
      i++;
    }
  }

  return content.length;
}
