import { ParameterSetting, StatefulParameter } from '@codifycli/plugin-core';
import { StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import path from 'node:path';

type Settings = Record<string, unknown>;

/**
 * Parses JSON with comments and trailing commas (JSONC), the format editors such as Zed and VS Code use for their
 * settings files. Comments inside strings are kept.
 */
export function parseJsonc(text: string): unknown {
  let result = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];

    if (inString) {
      result += char;
      if (char === '\\') {
        result += next ?? '';
        i++;
      } else if (char === '"') {
        inString = false;
      }

      continue;
    }

    if (char === '"') {
      inString = true;
      result += char;
    } else if (char === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      result += '\n';
    } else if (char === '/' && next === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
    } else {
      result += char;
    }
  }

  // Trailing commas before a closing bracket. Strings can't contain a raw newline, but they can contain ",}" so only
  // remove commas outside of strings.
  return JSON.parse(removeTrailingCommas(result));
}

function removeTrailingCommas(text: string): string {
  let result = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (inString) {
      result += char;
      if (char === '\\') {
        result += text[i + 1] ?? '';
        i++;
      } else if (char === '"') {
        inString = false;
      }

      continue;
    }

    if (char === '"') {
      inString = true;
    } else if (char === ',') {
      let j = i + 1;
      while (j < text.length && /\s/.test(text[j])) j++;
      if (text[j] === '}' || text[j] === ']') continue;
    }

    result += char;
  }

  return result;
}

/** Reads a JSON or JSONC file as an object. Null when the file doesn't exist or isn't an object. */
export async function readJsonSettingsFile(filePath: string): Promise<Settings | null> {
  let content: string;
  try {
    content = await fs.readFile(filePath, 'utf8');
  } catch {
    return null;
  }

  if (content.trim() === '') {
    return {};
  }

  const parsed = parseJsonc(content);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${filePath} doesn't contain a JSON object`);
  }

  return parsed as Settings;
}

/** Writes an object as formatted JSON, creating the folder when needed. Comments of the previous file are not kept. */
export async function writeJsonSettingsFile(filePath: string, settings: Settings): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, JSON.stringify(settings, null, 2) + '\n', 'utf8');
}

/** Reads the file, lets `change` edit it, and writes it back. */
export async function updateJsonSettingsFile(filePath: string, change: (settings: Settings) => void): Promise<void> {
  const settings = (await readJsonSettingsFile(filePath)) ?? {};
  change(settings);
  await writeJsonSettingsFile(filePath, settings);
}

/**
 * Manages the top-level keys of a JSON (or JSONC) settings file. Only the declared keys are written; the other keys of
 * the file are kept. Keys listed in `excludedKeys` belong to another parameter (ex: MCP servers) and are left alone.
 */
export class JsonSettingsFileParameter<T extends StringIndexedObject> extends StatefulParameter<T, Settings> {
  constructor(
    private readonly filePath: () => string,
    private readonly excludedKeys: string[] = [],
  ) {
    super();
  }

  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(): Promise<Settings | null> {
    const settings = await readJsonSettingsFile(this.filePath());
    if (!settings) {
      return null;
    }

    for (const key of this.excludedKeys) {
      delete settings[key];
    }

    return settings;
  }

  async add(valueToAdd: Settings): Promise<void> {
    await updateJsonSettingsFile(this.filePath(), (settings) => {
      Object.assign(settings, valueToAdd);
    });
  }

  async modify(newValue: Settings, previousValue: Settings): Promise<void> {
    await updateJsonSettingsFile(this.filePath(), (settings) => {
      for (const key of Object.keys(previousValue)) {
        if (!(key in newValue)) {
          delete settings[key];
        }
      }

      Object.assign(settings, newValue);
    });
  }

  async remove(valueToRemove: Settings): Promise<void> {
    if (!(await readJsonSettingsFile(this.filePath()))) {
      return;
    }

    await updateJsonSettingsFile(this.filePath(), (settings) => {
      for (const key of Object.keys(valueToRemove)) {
        delete settings[key];
      }
    });
  }
}
