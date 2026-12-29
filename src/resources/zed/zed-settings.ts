import { applyEdits, findNodeAtLocation, modify, parse, ParseError, parseTree, printParseErrorCode } from 'jsonc-parser';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export type Settings = Record<string, unknown>;

/** The keys of settings.json that have their own parameter */
export const EXTENSIONS_KEY = 'auto_install_extensions';
export const MCP_SERVERS_KEY = 'context_servers';

export interface ZedMcpServer {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
}

/**
 * Zed reads the same file on macOS and Linux. Called without arguments it uses this machine's home folder and, on
 * Linux, $XDG_CONFIG_HOME. With a home folder it only uses the XDG folder passed (a default parameter would also
 * fill in an explicit undefined from the environment).
 */
export function zedSettingsPath(home?: string, xdgConfigHome?: string): string {
  if (home === undefined) {
    home = os.homedir();
    xdgConfigHome = process.platform === 'linux' ? process.env.XDG_CONFIG_HOME : undefined;
  }

  return path.join(xdgConfigHome || path.join(home, '.config'), 'zed', 'settings.json');
}

/** Reads settings.json, which Zed writes with comments and trailing commas. */
export function parseSettings(text: string): Settings {
  if (!text.trim()) return {};

  const errors: ParseError[] = [];
  const parsed: unknown = parse(text, errors, { allowTrailingComma: true });
  if (errors.length > 0) {
    const line = text.slice(0, errors[0].offset).split('\n').length;
    throw new Error(`${printParseErrorCode(errors[0].error)} on line ${line}`);
  }

  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Settings : {};
}

/** A key (or a path of keys) and its new value. undefined removes it. */
export type SettingsChange = [key: string | string[], value: unknown];

/** Changes only the given keys of settings.json, so comments, formatting and every other setting stay. */
export function changeSettings(text: string, changes: SettingsChange[]): string {
  let result = text.trim() ? text : '{}\n';
  for (const [key, value] of changes) {
    const keys = Array.isArray(key) ? key : [key];
    if (value === undefined && !hasKey(result, keys)) continue; // modify() throws when there's nothing to remove

    const edits = modify(result, keys, value, {
      formattingOptions: { insertSpaces: true, tabSize: 2 },
    });
    result = applyEdits(result, edits);
  }

  return result.endsWith('\n') ? result : `${result}\n`;
}

function hasKey(text: string, keys: string[]): boolean {
  const root = parseTree(text, [], { allowTrailingComma: true });
  return Boolean(root && findNodeAtLocation(root, keys));
}

/** The extensions Zed is told to install: { "auto_install_extensions": { "toml": true } } */
export function listedExtensions(settings: Settings): string[] {
  return Object.entries((settings[EXTENSIONS_KEY] ?? {}) as Record<string, unknown>)
    .filter(([, install]) => install === true)
    .map(([id]) => id);
}

/** The MCP servers with a command or a URL. Extensions keep the settings of theirs under the same key. */
export function customMcpServers(settings: Settings): Record<string, ZedMcpServer> {
  const servers = Object.entries((settings[MCP_SERVERS_KEY] ?? {}) as Record<string, ZedMcpServer>);
  return Object.fromEntries(servers.filter(([, s]) => typeof s?.command === 'string' || typeof s?.url === 'string'));
}

async function readText(file: string): Promise<string> {
  try {
    return await fs.readFile(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return '';
    throw error;
  }
}

export async function readZedSettings(): Promise<Settings> {
  const file = zedSettingsPath();
  try {
    return parseSettings(await readText(file));
  } catch (error) {
    throw new Error(`Unable to read Zed's settings (${file}): ${(error as Error).message}`);
  }
}

export async function changeZedSettings(changes: SettingsChange[]): Promise<void> {
  if (changes.length === 0) return;

  await readZedSettings(); // refuse to edit a file that doesn't parse
  const file = zedSettingsPath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, changeSettings(await readText(file), changes), 'utf8');
}
