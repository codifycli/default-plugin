import { ParameterSetting, Plan, StatefulParameter } from '@codifycli/plugin-core';
import { StringIndexedObject } from '@codifycli/schemas';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

type Settings = Record<string, unknown>;

export const SCHEMA_URL = 'https://opencode.ai/config.json';

/** OpenCode reads ~/.config/opencode/opencode.json or opencode.jsonc. Codify edits the one that exists (json first). */
export function configPaths(home = os.homedir()): string[] {
  const dir = path.join(home, '.config', 'opencode');
  return [path.join(dir, 'opencode.json'), path.join(dir, 'opencode.jsonc')];
}

export async function findConfigPath(exists: (file: string) => Promise<boolean>, home = os.homedir()): Promise<string> {
  const [json, jsonc] = configPaths(home);
  if (await exists(json)) return json;
  if (await exists(jsonc)) return jsonc;
  return json;
}

/** Removes // and /* *\/ comments and trailing commas (JSONC), leaving strings alone. */
export function stripJsonc(text: string): string {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const next = text[i + 1];
    if (inString) {
      out += char;
      if (char === '\\') {
        out += next ?? '';
        i++;
      } else if (char === '"') {
        inString = false;
      }
    } else if (char === '"') {
      inString = true;
      out += char;
    } else if (char === '/' && next === '/') {
      while (i < text.length && text[i] !== '\n') i++;
      out += '\n';
    } else if (char === '/' && next === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
    } else {
      out += char;
    }
  }

  return out.replaceAll(/,(\s*[}\]])/g, '$1');
}

export function parseConfig(text: string): Settings {
  if (!text.trim()) return {};
  const parsed = JSON.parse(stripJsonc(text));
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Settings : {};
}

/** The declared keys of the file (without $schema), for refresh. */
export function readDeclared(file: Settings): Settings {
  const { $schema: _schema, ...rest } = file;
  return rest;
}

/** Sets the keys in `values` (each replaced whole), removes `remove`, keeps every other key. */
export function updateConfig(file: Settings, values: Settings, remove: string[] = []): Settings {
  const result: Settings = { $schema: SCHEMA_URL, ...file };
  for (const key of remove) delete result[key];
  return { ...result, ...values };
}

async function exists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

async function readFile(file: string): Promise<Settings> {
  try {
    return parseConfig(await fs.readFile(file, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw new Error(`Couldn't read ${file}: ${(error as Error).message}`);
  }
}

async function writeFile(file: string, data: Settings): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

/** Keys of ~/.config/opencode/opencode.json(c). Keys the config doesn't declare stay as they are. */
export class OpenCodeConfigParameter extends StatefulParameter<StringIndexedObject, Settings> {
  getSettings(): ParameterSetting {
    return { type: 'object' };
  }

  override async refresh(): Promise<Settings | null> {
    const file = await findConfigPath(exists);
    if (!(await exists(file))) return null;
    return readDeclared(await readFile(file));
  }

  async add(valueToAdd: Settings): Promise<void> {
    const file = await findConfigPath(exists);
    await writeFile(file, updateConfig(await readFile(file), valueToAdd));
  }

  async modify(newValue: Settings, previousValue: Settings): Promise<void> {
    const file = await findConfigPath(exists);
    const removed = Object.keys(previousValue).filter((key) => !(key in newValue));
    await writeFile(file, updateConfig(await readFile(file), newValue, removed));
  }

  async remove(valueToRemove: Settings, _plan: Plan<StringIndexedObject>): Promise<void> {
    const file = await findConfigPath(exists);
    if (!(await exists(file))) return;
    await writeFile(file, updateConfig(await readFile(file), {}, Object.keys(valueToRemove)));
  }
}
