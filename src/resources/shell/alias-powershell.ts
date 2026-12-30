import { FileUtils, getPowerShellProfiles, psQuote } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

import { AliasDefinition } from './alias-parser.js';

/**
 * Aliases on Windows, in the PowerShell profiles (5.1's, and 7's when it is installed).
 *
 * A shell alias is text that replaces a word, so `gs -s` runs `git status -s`. PowerShell's own aliases (Set-Alias)
 * can only name another command, without arguments, so each alias is a function that passes its arguments on:
 *
 *   Remove-Item -LiteralPath 'Alias:gs' -Force -ErrorAction SilentlyContinue; function gs { git status @args }
 *
 * PowerShell runs an alias before a function of the same name, and has built in aliases for many short names (gc, gp,
 * gl, rm, ls...), so the built in alias is removed first. The value is PowerShell code.
 */
export function powerShellAliasLine(alias: string, value: string): string {
  return `Remove-Item -LiteralPath ${psQuote(`Alias:${alias}`)} -Force -ErrorAction SilentlyContinue; function ${alias} { ${value} @args }`;
}

const ALIAS_LINE_REGEX = /^\s*(?:Remove-Item -LiteralPath 'Alias:[^']*' -Force -ErrorAction SilentlyContinue;\s*)?function\s+([^\s{]+)\s*\{ (.*) @args \}\s*$/;

/** The aliases written by powerShellAliasLine in a profile. A later definition wins, like when the profile runs */
export function parsePowerShellAliases(contents: string): AliasDefinition[] {
  const aliases = new Map<string, string>();
  for (const line of contents.split(/\r?\n/)) {
    const match = line.match(ALIAS_LINE_REGEX);
    if (match) {
      aliases.set(match[1], match[2]);
    }
  }

  return [...aliases].map(([alias, value]) => ({ alias, value }));
}

/** Windows PowerShell 5.1 and PowerShell 7 read separate profiles: an alias counts when one of them defines it */
export async function readPowerShellAliases(): Promise<AliasDefinition[]> {
  const aliases = new Map<string, string>();
  for (const profile of await getPowerShellProfiles()) {
    const contents = await fs.readFile(profile, 'utf8').catch(() => '');
    for (const { alias, value } of parsePowerShellAliases(contents)) {
      if (!aliases.has(alias)) {
        aliases.set(alias, value);
      }
    }
  }

  return [...aliases].map(([alias, value]) => ({ alias, value }));
}

/** A value PowerShell can hold on one line of the profile */
export function isValidPowerShellAliasValue(value: string): boolean {
  return !/[\n\r]/.test(value);
}

export async function addPowerShellAlias(alias: string, value: string): Promise<void> {
  if (!isValidPowerShellAliasValue(value)) {
    throw new Error(`The value of alias ${alias} has a line break: on Windows an alias is one line of your PowerShell profile.`);
  }

  // Every installed PowerShell's profile, with the apply notes (new window, execution policy)
  await FileUtils.addToShellRc(powerShellAliasLine(alias, value));
}

export async function removePowerShellAlias(alias: string, value: string): Promise<void> {
  await FileUtils.removeLineFromShellRc(powerShellAliasLine(alias, value));
}
