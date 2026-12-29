import path from 'node:path';
import { Document, isMap, parseDocument } from 'yaml';

export const RELEASES_URL = 'https://github.com/jesseduffield/lazygit/releases';

/** Where the Linux release binary goes */
export const RELEASE_BINARY = '/usr/local/bin/lazygit';

export type LazygitSettings = Record<string, unknown>;

/**
 * lazygit's config folder, the way lazygit finds it: CONFIG_DIR, then $XDG_CONFIG_HOME/lazygit, then
 * ~/Library/Application Support/lazygit on a Mac and ~/.config/lazygit elsewhere. Used when
 * `lazygit --print-config-dir` can't be asked.
 */
export function defaultConfigDir(home: string, env: { CONFIG_DIR?: string; XDG_CONFIG_HOME?: string }, isMacOS: boolean): string {
  if (env.CONFIG_DIR) {
    return env.CONFIG_DIR;
  }

  if (env.XDG_CONFIG_HOME) {
    return path.join(env.XDG_CONFIG_HOME, 'lazygit');
  }

  return isMacOS
    ? path.join(home, 'Library', 'Application Support', 'lazygit')
    : path.join(home, '.config', 'lazygit');
}

/** The folder in the output of `lazygit --print-config-dir` (its last line that is an absolute path) */
export function parseConfigDir(output: string): string | null {
  const line = output.split(/\r?\n/).map((l) => l.trim()).reverse().find((l) => l.startsWith('/'));
  return line ?? null;
}

/** The version in the URL GitHub redirects releases/latest to: .../releases/tag/v0.57.0 → 0.57.0 */
export function versionFromTagUrl(url: string | null): string | null {
  const match = url?.match(/\/tag\/v?(\d+\.\d+\.\d+)$/);
  return match ? match[1] : null;
}

/**
 * The names the Linux release archive can have. Older releases capitalized the OS (lazygit_0.44.1_Linux_x86_64),
 * newer ones don't, so both are tried.
 */
export function linuxReleaseAssets(version: string, arch: string = process.arch): string[] {
  const cpu = arch === 'x64' ? 'x86_64' : (arch === 'arm64' ? 'arm64' : null);
  if (!cpu) {
    throw new Error(`lazygit has no Linux release for this CPU (${arch}). Install it with your package manager and apply again.`);
  }

  return [`lazygit_${version}_linux_${cpu}.tar.gz`, `lazygit_${version}_Linux_${cpu}.tar.gz`];
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Paths to every value in the settings that isn't a nested object. Lists are values of their own */
export function leafPaths(settings: LazygitSettings, prefix: string[] = []): string[][] {
  const paths: string[][] = [];
  for (const [key, value] of Object.entries(settings)) {
    if (isPlainObject(value) && Object.keys(value).length > 0) {
      paths.push(...leafPaths(value, [...prefix, key]));
    } else {
      paths.push([...prefix, key]);
    }
  }

  return paths;
}

function getPath(source: unknown, keys: string[]): { found: boolean; value?: unknown } {
  let current = source;
  for (const key of keys) {
    if (!isPlainObject(current) || !(key in current)) {
      return { found: false };
    }

    current = current[key];
  }

  return { found: true, value: current };
}

function setPath(target: Record<string, unknown>, keys: string[], value: unknown): void {
  let current = target;
  for (const key of keys.slice(0, -1)) {
    if (!isPlainObject(current[key])) {
      current[key] = {};
    }

    current = current[key] as Record<string, unknown>;
  }

  current[keys.at(-1)!] = value;
}

/** The part of the file's settings that the config asks about, in the config's shape */
export function pickSettings(file: LazygitSettings, desired: LazygitSettings): LazygitSettings {
  const result: LazygitSettings = {};
  for (const keys of leafPaths(desired)) {
    const { found, value } = getPath(file, keys);
    if (found) {
      setPath(result, keys, value);
    }
  }

  return result;
}

/** Reads config.yml. An empty or missing file has no settings */
export function parseConfigFile(contents: string): LazygitSettings {
  const value = parseDocument(contents).toJS();
  return isPlainObject(value) ? value : {};
}

/** Removes maps left empty by a delete, from the deepest up, so taking out gui.theme.x doesn't leave "gui: {}" */
function pruneEmpty(document: Document, keys: string[]): void {
  for (let length = keys.length - 1; length > 0; length--) {
    const parent = keys.slice(0, length);
    const node = document.getIn(parent);
    if (isMap(node) && node.items.length === 0) {
      document.deleteIn(parent);
    } else {
      break;
    }
  }
}

/**
 * Writes settings into the text of config.yml and takes out the settings at `remove`. The YAML document is edited in
 * place, so comments and settings the config doesn't mention are kept.
 */
export function updateConfigFile(contents: string, set: LazygitSettings, remove: string[][] = []): string {
  const document = parseDocument(contents);
  if (!isMap(document.contents)) {
    document.contents = document.createNode({}) as never;
  }

  for (const keys of remove) {
    if (document.hasIn(keys)) {
      document.deleteIn(keys);
      pruneEmpty(document, keys);
    }
  }

  for (const keys of leafPaths(set)) {
    const { value } = getPath(set, keys);
    document.setIn(keys, document.createNode(value));
  }

  const isEmpty = isMap(document.contents) && document.contents.items.length === 0 && !document.commentBefore && !document.comment;
  return isEmpty ? '' : document.toString();
}

/** The settings paths in `previous` that are gone from `next` */
export function removedPaths(next: LazygitSettings, previous: LazygitSettings): string[][] {
  const kept = new Set(leafPaths(next).map((keys) => keys.join('\u0000')));
  return leafPaths(previous).filter((keys) => !kept.has(keys.join('\u0000')));
}
