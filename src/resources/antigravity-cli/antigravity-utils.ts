import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export type JsonObject = Record<string, unknown>;

export const INSTALL_SCRIPT_URL = 'https://antigravity.google/cli/install.sh';

/** The installer puts the agy binary here on macOS and Linux */
export function binaryPath(home = os.homedir()): string {
  return path.join(home, '.local', 'bin', 'agy');
}

/** The CLI's own settings (permissions, model provider, sandbox) */
export function settingsPath(home = os.homedir()): string {
  return path.join(home, '.gemini', 'antigravity-cli', 'settings.json');
}

/**
 * The MCP servers every Antigravity surface reads. Before the move to ~/.gemini/config (mid 2026) the CLI kept them in
 * ~/.gemini/antigravity-cli/mcp_config.json: that file is used when it's the only one there.
 */
export function mcpConfigPaths(home = os.homedir()): { current: string; legacy: string } {
  return {
    current: path.join(home, '.gemini', 'config', 'mcp_config.json'),
    legacy: path.join(home, '.gemini', 'antigravity-cli', 'mcp_config.json'),
  };
}

export async function findMcpConfigPath(exists: (file: string) => Promise<boolean>, home = os.homedir()): Promise<string> {
  const { current, legacy } = mcpConfigPaths(home);
  if (!(await exists(current)) && await exists(legacy)) {
    return legacy;
  }

  return current;
}

export function parseJsonObject(text: string): JsonObject {
  if (!text.trim()) return {};
  const parsed = JSON.parse(text);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as JsonObject : {};
}

/** Sets the keys in `values` (each replaced whole), removes `remove`, keeps every other key. */
export function updateKeys(file: JsonObject, values: JsonObject, remove: string[] = []): JsonObject {
  const result: JsonObject = { ...file };
  for (const key of remove) delete result[key];
  return { ...result, ...values };
}

/** The mcpServers map of mcp_config.json */
export function readMcpServers(file: JsonObject): JsonObject {
  const servers = file.mcpServers;
  return servers && typeof servers === 'object' && !Array.isArray(servers) ? servers as JsonObject : {};
}

/** mcp_config.json with the servers in `values` set (each replaced whole) and `remove` taken out. Other servers stay. */
export function updateMcpServers(file: JsonObject, values: JsonObject, remove: string[] = []): JsonObject {
  return { ...file, mcpServers: updateKeys(readMcpServers(file), values, remove) };
}

export async function fileExists(file: string): Promise<boolean> {
  try {
    await fs.access(file);
    return true;
  } catch {
    return false;
  }
}

export async function readJsonFile(file: string): Promise<JsonObject> {
  try {
    return parseJsonObject(await fs.readFile(file, 'utf8'));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return {};
    throw new Error(`Couldn't read ${file}: ${(error as Error).message}`);
  }
}

export async function writeJsonFile(file: string, data: JsonObject): Promise<void> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, JSON.stringify(data, null, 2) + '\n', 'utf8');
}
