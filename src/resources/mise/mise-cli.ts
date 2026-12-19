import { getPty, SpawnStatus } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

import { escapeSingleQuoted } from '../../utils/shell-escape.js';
import { currentGlobalSpecs, globalConfigPath, readToolOptions } from './mise-utils.js';

// MISE_YES answers mise's confirmation prompts, so an apply never waits for input
export const MISE_ENV = { MISE_YES: '1' };

export const quote = (value: string) => `'${escapeSingleQuoted(value)}'`;

/**
 * The tool@version list of the global config (see currentGlobalSpecs). `mise outdated` asks the network for the newest
 * releases. When that fails (offline), keywords count as up to date.
 *
 * interactive: true because the plugin also calls this during apply, where the shell RC (and ~/.local/bin) isn't
 * sourced.
 */
export async function readGlobalSpecs(): Promise<null | string[]> {
  const $ = getPty();

  const ls = await $.spawnSafe('mise ls --global --json', { interactive: true });
  if (ls.status === SpawnStatus.ERROR) {
    return null;
  }

  const outdated = await $.spawnSafe('mise outdated --json', { interactive: true });
  return currentGlobalSpecs(ls.data, outdated.status === SpawnStatus.SUCCESS ? outdated.data : '{}');
}

export async function readGlobalToolOptions(tool: string): Promise<Record<string, string>> {
  const contents = await fs.readFile(globalConfigPath(), 'utf8').catch(() => '');
  return readToolOptions(contents, tool);
}

/**
 * `mise use --global` installs the tools and writes them to the global config. It replaces every version of a tool
 * that is already there, so pass all the versions a tool should keep in one call.
 */
export async function miseUse(specs: string[]): Promise<void> {
  const $ = getPty();
  await $.spawn(`mise use --global ${specs.map(quote).join(' ')}`, { env: MISE_ENV, interactive: true });
}

/**
 * `mise unuse --global` removes one request (tool@version) or every request of a tool (tool) from the global config,
 * and deletes the installs nothing else uses. mise before 2024.11 has no `unuse`: then `use --remove` drops the whole
 * tool, which only happens when `removeWholeTool` says nothing of it should stay.
 */
export async function miseUnuse(spec: string, tool: string, removeWholeTool: boolean): Promise<void> {
  const $ = getPty();

  const { status } = await $.spawnSafe(`mise unuse --global ${quote(spec)}`, { env: MISE_ENV, interactive: true });
  if (status === SpawnStatus.SUCCESS || !removeWholeTool) {
    return;
  }

  await $.spawn(`mise use --global --remove ${quote(tool)}`, { env: MISE_ENV, interactive: true });
}
