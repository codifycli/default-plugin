import { getPty } from '@codifycli/plugin-core';
import { shellArg } from '../../../utils/shell-escape.js';

/**
 * goenv comes in two flavours: 2.x (the bash scripts, cloned from GitHub on Linux) and 3.x (a rewrite in Go, what
 * Homebrew installs). 3.x deprecates `goenv global` and `goenv versions` (they print a warning) and prompts after
 * `goenv install` ("Set Go 1.x as your global default? [Y/n]"), so the commands differ per major version. Every command
 * here is non-interactive.
 */
export interface GoenvCommands {
  install(version: string): string;
  listInstalled: string;
  readGlobal: string;
  setGlobal(version: string): string;
  uninstall(version: string): string;
}

const V2_COMMANDS: GoenvCommands = {
  install: (version) => `goenv install --skip-existing --quiet ${shellArg(version)}`,
  listInstalled: 'goenv versions --bare',
  readGlobal: 'goenv global',
  setGlobal: (version) => `goenv global ${shellArg(version)}`,
  uninstall: (version) => `goenv uninstall --force ${shellArg(version)}`,
};

const V3_COMMANDS: GoenvCommands = {
  // --quiet skips the "set as global default?" prompt, --yes answers any other prompt
  install: (version) => `goenv install --skip-existing --quiet --yes ${shellArg(version)}`,
  listInstalled: 'goenv list --bare',
  // 3.x has no replacement that shows only the global version (`goenv current` includes local .go-version files), so
  // keep the legacy command and drop its deprecation warning (stderr)
  readGlobal: 'goenv global 2>/dev/null',
  setGlobal: (version) => `goenv use ${shellArg(version)} --global --yes --quiet`,
  uninstall: (version) => `goenv uninstall --yes ${shellArg(version)}`,
};

/** The major version from `goenv --version` ("goenv 3.2.3"), or null when it can't be read */
export function parseGoenvMajorVersion(output: string): null | number {
  const match = output.match(/goenv\s+v?(\d+)\.\d+/);
  return match ? Number.parseInt(match[1], 10) : null;
}

export function commandsForMajorVersion(major: null | number): GoenvCommands {
  return major !== null && major >= 3 ? V3_COMMANDS : V2_COMMANDS;
}

/** Not cached: goenv can be installed or upgraded between refresh and apply. */
export async function goenvCommands(): Promise<GoenvCommands> {
  const $ = getPty();
  const { data } = await $.spawnSafe('goenv --version', { interactive: true });
  return commandsForMajorVersion(parseGoenvMajorVersion(data));
}
