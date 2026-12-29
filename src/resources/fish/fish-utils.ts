import os from 'node:os';
import path from 'node:path';

/** Fisher installs itself as a plugin. It's the plugin manager, so it's never reported as one of the user's plugins. */
export const FISHER_PLUGIN = 'jorgebucaran/fisher';
export const FISHER_URL = 'https://raw.githubusercontent.com/jorgebucaran/fisher/main/functions/fisher.fish';

/** Plugin names as fisher takes them: owner/repo (GitHub), an optional @ref, or a local path. */
export const PLUGIN_REGEX = /^[\w.~/@+-]+$/;

/** fish abbreviation names: no spaces, quotes or shell syntax. */
export const ABBREVIATION_NAME_REGEX = /^[^\s/\\$`=|&;()<>'"#{}*?[\]]+$/;

/** One line only: the expansion is written inside single quotes on one line of a fish file. */
export const ABBREVIATION_VALUE_REGEX = /^[^\n\r]+$/;

export const ABBREVIATIONS_HEADER = '# Managed by Codify (the fish resource). Edit your config instead: changes here are overwritten.';

export function fishConfigDir(home = os.homedir()): string {
  return path.join(home, '.config', 'fish');
}

export function abbreviationsFile(home = os.homedir()): string {
  return path.join(fishConfigDir(home), 'conf.d', 'codify-abbreviations.fish');
}

/** Quotes a value for fish. Inside fish single quotes only \' and \\ are escapes, unlike POSIX shells. */
export function fishQuote(value: string): string {
  return `'${value.replaceAll('\\', '\\\\').replaceAll("'", String.raw`\'`)}'`;
}

export function fishUnquote(quoted: string): string {
  const inner = quoted.startsWith("'") && quoted.endsWith("'") ? quoted.slice(1, -1) : quoted;
  return inner.replaceAll(/\\(['\\])/g, '$1');
}

const ABBREVIATION_LINE = /^abbr --add --global (\S+) ('(?:[^'\\]|\\.)*')\s*$/;

export function renderAbbreviations(abbreviations: Record<string, string>): string {
  const lines = Object.entries(abbreviations)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, expansion]) => `abbr --add --global ${name} ${fishQuote(expansion)}`);

  return [ABBREVIATIONS_HEADER, ...lines, ''].join('\n');
}

export function parseAbbreviations(contents: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const line of contents.split('\n')) {
    const match = line.trim().match(ABBREVIATION_LINE);
    if (match) {
      result[match[1]] = fishUnquote(match[2]);
    }
  }

  return result;
}

/** `fisher list` prints one plugin per line. Fisher itself is left out. */
export function parseFisherList(output: string): string[] {
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && PLUGIN_REGEX.test(line))
    .filter((line) => !isSamePlugin(line, FISHER_PLUGIN));
}

/** GitHub names are case insensitive, and fisher keeps a trailing slash out of its list. */
export function isSamePlugin(a: string, b: string): boolean {
  const normalize = (value: string) => value.trim().replace(/\/+$/, '').toLowerCase();
  return normalize(a) === normalize(b);
}

/** The login shell from `getent passwd <user>` (Linux) or `dscl . -read /Users/<user> UserShell` (macOS). */
export function parseLoginShell(output: string, macOS: boolean): string | undefined {
  const text = output.trim();
  if (!text) {
    return undefined;
  }

  if (macOS) {
    const match = text.match(/UserShell:\s*(\S+)/);
    return match?.[1];
  }

  const fields = text.split('\n')[0].split(':');
  return fields.length >= 7 ? fields[6].trim() || undefined : undefined;
}

export function isFishPath(shellPath: string | undefined): boolean {
  return Boolean(shellPath) && path.basename(shellPath!.trim()) === 'fish';
}

/**
 * The shell to go back to when fish stops being the login shell: the one Codify was started from when that isn't fish
 * and is an allowed login shell, else the system's default (zsh on macOS, bash on Linux).
 */
export function fallbackShell(currentShellEnv: string | undefined, allowedShells: string[], macOS: boolean): string {
  if (currentShellEnv && !isFishPath(currentShellEnv) && allowedShells.includes(currentShellEnv)) {
    return currentShellEnv;
  }

  return macOS ? '/bin/zsh' : '/bin/bash';
}

/** The lines of /etc/shells that name a shell (comments and blank lines left out). */
export function parseEtcShells(contents: string): string[] {
  return contents
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'));
}

export function removeFromEtcShells(contents: string, shellPath: string): string {
  return contents
    .split('\n')
    .filter((line) => line.trim() !== shellPath)
    .join('\n');
}
