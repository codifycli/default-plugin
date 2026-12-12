import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Document, isMap, parseDocument } from 'yaml';

/** Hermes keeps everything in ~/.hermes (HERMES_HOME moves it) */
export function hermesHome(): string {
  return process.env.HERMES_HOME || path.join(os.homedir(), '.hermes');
}

export function hermesConfigPath(): string {
  return path.join(hermesHome(), 'config.yaml');
}

export function hermesEnvPath(): string {
  return path.join(hermesHome(), '.env');
}

export async function readFileOrEmpty(filePath: string): Promise<string> {
  try {
    return await fs.readFile(filePath, 'utf8');
  } catch {
    return '';
  }
}

async function writeFile(filePath: string, content: string, mode?: number): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, { encoding: 'utf8', mode });
  if (mode !== undefined) {
    // The mode above only applies to a new file
    await fs.chmod(filePath, mode);
  }
}

// ── config.yaml ──

function parse(content: string): Document {
  const doc = parseDocument(content);
  if (doc.errors.length > 0) {
    throw new Error(`Unable to parse ${hermesConfigPath()}: ${doc.errors[0].message}`);
  }

  return doc;
}

/** The top level of a config.yaml as a plain object ({} when empty or not a mapping) */
export function parseConfig(content: string): Record<string, unknown> {
  const value = parse(content).toJS();
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/**
 * Sets and deletes top level keys of a config.yaml. Comments and the keys that aren't touched stay as they are
 * (Hermes writes a commented config on install).
 */
export function updateConfig(content: string, set: Record<string, unknown>, remove: string[] = []): string {
  const doc = parse(content);
  if (!isMap(doc.contents)) {
    doc.contents = doc.createNode({}) as typeof doc.contents;
  }

  for (const key of remove) {
    doc.delete(key);
  }

  for (const [key, value] of Object.entries(set)) {
    doc.set(key, doc.createNode(value));
  }

  return doc.toString();
}

/** Sets (value) or deletes (undefined) one entry of the mcp_servers mapping */
export function updateMcpServer(content: string, name: string, value: Record<string, unknown> | undefined): string {
  const doc = parse(content);
  if (!isMap(doc.contents)) {
    doc.contents = doc.createNode({}) as typeof doc.contents;
  }

  if (value === undefined) {
    doc.deleteIn(['mcp_servers', name]);
  } else {
    if (!isMap(doc.get('mcp_servers'))) {
      doc.set('mcp_servers', doc.createNode({}));
    }

    doc.setIn(['mcp_servers', name], doc.createNode(value));
  }

  return doc.toString();
}

export async function readConfig(): Promise<Record<string, unknown>> {
  return parseConfig(await readFileOrEmpty(hermesConfigPath()));
}

export async function editConfig(edit: (content: string) => string): Promise<void> {
  const filePath = hermesConfigPath();
  await writeFile(filePath, edit(await readFileOrEmpty(filePath)));
}

// ── .env ──

const ENV_LINE = /^\s*(?:export\s+)?([A-Za-z_]\w*)\s*=(.*)$/;

function unquote(raw: string): string {
  const value = raw.trim();
  if (value.length >= 2 && (value[0] === '"' || value[0] === "'") && value.at(-1) === value[0]) {
    const inner = value.slice(1, -1);
    return value[0] === '"' ? inner.replaceAll(String.raw`\"`, '"').replaceAll('\\\\', '\\') : inner;
  }

  return value;
}

function quote(value: string): string {
  return /^[\w./:@+-]*$/.test(value) ? value : `"${value.replaceAll('\\', '\\\\').replaceAll('"', String.raw`\"`)}"`;
}

/** The variables of a .env file */
export function parseEnv(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of content.split('\n')) {
    const match = line.match(ENV_LINE);
    if (match) {
      result[match[1]] = unquote(match[2]);
    }
  }

  return result;
}

/**
 * Sets (string) or deletes (undefined) variables of a .env file. A variable already in the file is changed where it is,
 * new ones are added at the end. Comments and other variables stay.
 */
export function updateEnv(content: string, changes: Record<string, string | undefined>): string {
  const pending = new Map(Object.entries(changes));
  const lines: string[] = [];

  for (const line of content === '' ? [] : content.replace(/\n$/, '').split('\n')) {
    const name = line.match(ENV_LINE)?.[1];
    if (name === undefined || !pending.has(name)) {
      lines.push(line);
      continue;
    }

    const value = pending.get(name);
    pending.delete(name);
    if (value !== undefined) {
      lines.push(`${name}=${quote(value)}`);
    }
  }

  for (const [name, value] of pending) {
    if (value !== undefined) {
      lines.push(`${name}=${quote(value)}`);
    }
  }

  return lines.length > 0 ? `${lines.join('\n')}\n` : '';
}

export async function readEnv(): Promise<Record<string, string>> {
  return parseEnv(await readFileOrEmpty(hermesEnvPath()));
}

export async function editEnv(changes: Record<string, string | undefined>): Promise<void> {
  const filePath = hermesEnvPath();
  await writeFile(filePath, updateEnv(await readFileOrEmpty(filePath), changes), 0o600);
}
