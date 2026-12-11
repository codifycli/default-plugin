import { Shell } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';
import { parse as parseToml } from 'smol-toml';

/*
 * Pure helpers shared by the mise resources. Everything that runs mise is in mise-cli.ts.
 */

// A tool is a registry name (node), a backend identifier (npm:prettier, github:BurntSushi/ripgrep) or a scoped npm
// package (npm:@antfu/ni). It can't end with @, so the version starts after the last @.
const TOOL = String.raw`[\w.:/+-](?:[\w.:/@+-]*[\w.:/+-])?`;
const VERSION = String.raw`[\w.:/+-]+`;

export const TOOL_NAME_REGEX = new RegExp(`^${TOOL}$`);
export const TOOL_VERSION_REGEX = new RegExp(`^${VERSION}$`);
export const TOOL_SPEC_REGEX = new RegExp(`^${TOOL}@${VERSION}$`);

// Tool options go inside brackets (github:BurntSushi/ripgrep[bin=rg]@14), so keys and values can't hold , = [ ]
export const OPTION_KEY_REGEX = /^[\w.-]+$/;
export const OPTION_VALUE_REGEX = /^[\w.:/+~-]+$/;

/** Keywords that move to a newer release on their own: each plan installs the newest one when it isn't yet. */
export const ROLLING_KEYWORDS = ['latest', 'lts'];

export interface ToolSpec {
  tool: string;
  version: string;
}

export function parseToolSpec(spec: string): null | ToolSpec {
  const at = spec.lastIndexOf('@');
  if (at <= 0 || at === spec.length - 1) {
    return null;
  }

  return { tool: spec.slice(0, at), version: spec.slice(at + 1) };
}

/** `tool[key=value,...]@version`, the form `mise use` takes. Options are written to the config with the version. */
export function buildToolSpec(tool: string, version: string, options?: Record<string, string>): string {
  const entries = Object.entries(options ?? {});
  const bracket = entries.length > 0
    ? `[${entries.map(([key, value]) => `${key}=${value}`).join(',')}]`
    : '';

  return `${tool}${bracket}@${version}`;
}

/** Every spec listed for a tool, in the order they appear, so `mise use` keeps all of them. */
export function versionsOfTool(specs: string[], tool: string): string[] {
  return specs.filter((spec) => parseToolSpec(spec)?.tool === tool);
}

export interface MiseLsEntry {
  installed: boolean;
  requested: string;
  source?: string;
  tool: string;
}

/** Reads `mise ls --json`: one entry per requested version, in mise's order. */
export function parseMiseLs(json: string): MiseLsEntry[] {
  const parsed = parseJsonObject(json);
  if (!parsed) {
    return [];
  }

  const result: MiseLsEntry[] = [];
  for (const [tool, entries] of Object.entries(parsed)) {
    if (!Array.isArray(entries)) {
      continue;
    }

    for (const entry of entries) {
      if (entry?.requested_version) {
        result.push({
          installed: Boolean(entry.installed),
          requested: String(entry.requested_version),
          source: entry.source?.path,
          tool,
        });
      }
    }
  }

  return result;
}

/**
 * Tools whose `latest` / `lts` request has a newer release than the one installed, from `mise outdated --json`.
 * Only requests from the given config files count (outdated also reads the project config of the current folder).
 */
export function parseOutdatedKeywords(json: string, configPaths: string[]): string[] {
  const parsed = parseJsonObject(json);
  if (!parsed) {
    return [];
  }

  return Object.entries(parsed)
    .filter(([, entry]) => entry && ROLLING_KEYWORDS.includes(entry.requested)
      && (!entry.source?.path || configPaths.includes(entry.source.path)))
    .map(([tool, entry]) => `${tool}@${entry.requested}`);
}

/**
 * The tool@version list of the global config, as requested (lts, 22), not as resolved. Requests that aren't installed,
 * and keywords with a newer release out, are left out so the plan installs them.
 */
export function currentGlobalSpecs(lsJson: string, outdatedJson: string): string[] {
  const entries = parseMiseLs(lsJson);
  const configPaths = [...new Set(entries.map((e) => e.source).filter((s): s is string => Boolean(s)))];
  const outdated = new Set(parseOutdatedKeywords(outdatedJson, configPaths));

  const result: string[] = [];
  for (const { installed, requested, tool } of entries) {
    const spec = `${tool}@${requested}`;
    if (installed && !outdated.has(spec) && !result.includes(spec)) {
      result.push(spec);
    }
  }

  return result;
}

/**
 * The options of a tool in a mise config file: every key next to `version` in its table
 * (`rg = { version = "14", bin = "rg" }`). Returns {} when the tool is a plain version string.
 */
export function readToolOptions(tomlText: string, tool: string): Record<string, string> {
  let config: Record<string, unknown>;
  try {
    config = parseToml(tomlText) as Record<string, unknown>;
  } catch {
    return {};
  }

  const tools = config.tools as Record<string, unknown> | undefined;
  const value = tools?.[tool];
  const first = Array.isArray(value) ? value[0] : value;
  if (!first || typeof first !== 'object') {
    return {};
  }

  const options: Record<string, string> = {};
  for (const [key, option] of Object.entries(first as Record<string, unknown>)) {
    if (key !== 'version') {
      options[key] = typeof option === 'string' ? option : JSON.stringify(option);
    }
  }

  return options;
}

/** The global config `mise use -g` writes to. */
export function globalConfigPath(env: NodeJS.ProcessEnv = process.env, home = os.homedir()): string {
  const configDir = env.MISE_CONFIG_DIR
    || path.join(env.XDG_CONFIG_HOME || path.join(home, '.config'), 'mise');

  return path.join(configDir, 'config.toml');
}

/** Whether `mise ls --missing --json` run in a project lists tools from that project's own config files. */
export function hasMissingProjectTools(missingJson: string, directory: string): boolean {
  return parseMiseLs(missingJson).some((entry) => !entry.installed && entry.source && isInside(entry.source, directory));
}

/** `mise trust --show` prints `<path>: trusted` or `<path>: untrusted` for each config it found. */
export function isTrusted(showOutput: string): boolean {
  const states = showOutput.split('\n')
    .map((line) => line.match(/:\s*(trusted|untrusted)\s*$/)?.[1])
    .filter(Boolean);

  return states.length > 0 && states.every((state) => state === 'trusted');
}

/** Config files mise reads in a project directory (https://mise.jdx.dev/configuration.html). */
export const PROJECT_CONFIG_FILES = [
  'mise.toml', '.mise.toml', 'mise.local.toml', '.mise.local.toml', '.tool-versions',
  '.config/mise.toml', '.config/mise/config.toml', 'mise/config.toml', '.mise/config.toml',
];

function isInside(file: string, directory: string): boolean {
  const relative = path.relative(path.resolve(directory), path.resolve(file));
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

/** mise can activate itself in bash, zsh and fish. Codify writes to bash or zsh startup files. */
export function activationShell(shell: Shell | undefined, isMacOS: boolean): 'bash' | 'zsh' {
  if (shell === Shell.BASH) {
    return 'bash';
  }

  if (shell === Shell.ZSH) {
    return 'zsh';
  }

  return isMacOS ? 'zsh' : 'bash';
}

export function activationLine(shell: 'bash' | 'zsh'): string {
  return `eval "$(mise activate ${shell})"`;
}

/** Any line that already activates mise, including ones with a full path (eval "$(~/.local/bin/mise activate zsh)"). */
export function hasActivation(rcContents: string): boolean {
  return rcContents
    .split('\n')
    .some((line) => !line.trim().startsWith('#') && /\bmise["']?\s+activate\b/.test(line));
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
/**
 * Commands run in a shell whose rc file activates mise, and mise's hook prints warnings ("mise WARN  missing:
 * jq@1.8.0") to the terminal when the shell starts in a project. Those lines end up in the output around the JSON, so
 * parse from the first line that opens an object to the last closing brace.
 */
function parseJsonObject(output: string): null | Record<string, any> {
  const start = output.search(/^\{/m);
  const end = output.lastIndexOf('}');
  if (start === -1 || end < start) {
    return null;
  }

  try {
    const parsed = JSON.parse(output.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export type MiseSettingValue = boolean | number | string | string[];

/**
 * The [settings] of a mise config file as dotted keys: `[settings.python] uv_venv_auto = true` becomes
 * `{ "python.uv_venv_auto": true }`, the names `mise settings set` takes.
 */
export function readSettings(tomlText: string): Record<string, MiseSettingValue> {
  let config: Record<string, unknown>;
  try {
    config = parseToml(tomlText) as Record<string, unknown>;
  } catch {
    return {};
  }

  const result: Record<string, MiseSettingValue> = {};
  const visit = (prefix: string, value: unknown) => {
    if (value && typeof value === 'object' && !Array.isArray(value)) {
      for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
        visit(prefix ? `${prefix}.${key}` : key, nested);
      }

      return;
    }

    if (Array.isArray(value)) {
      result[prefix] = value.map(String);
    } else if (typeof value === 'boolean' || typeof value === 'number' || typeof value === 'string') {
      result[prefix] = value;
    }
  };

  visit('', config.settings);
  return result;
}

/** How `mise settings set` takes a value: lists are comma separated. */
export function formatSettingValue(value: MiseSettingValue): string {
  return Array.isArray(value) ? value.join(',') : String(value);
}

/**
 * Where a binary could be on a PATH, in PATH order (`~` expanded, duplicates and empty entries dropped). Used instead
 * of `which`: once `mise activate` ran, zsh's `which mise` prints the `mise` shell function instead of the binary.
 */
export function binaryCandidates(name: string, pathVar: string, home = os.homedir()): string[] {
  const dirs = pathVar.split(':')
    .map((dir) => dir.trim())
    .filter(Boolean)
    .map((dir) => (dir === '~' || dir.startsWith('~/') ? path.join(home, dir.slice(1)) : dir))
    .filter((dir) => path.isAbsolute(dir));

  return [...new Set(dirs.map((dir) => path.join(dir, name)))];
}

/** The last line of `echo "$PATH"`, so anything a shell RC prints before it is ignored. */
export function parsePathOutput(output: string): string {
  return output.split('\n').map((line) => line.trim()).filter(Boolean).at(-1) ?? '';
}
