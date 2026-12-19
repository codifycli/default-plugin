import os from 'node:os';
import path from 'node:path';

import { compareVersions, matchVersionPrefix } from '../../utils/version-aliases.js';

/** Microsoft's index of .NET release channels (8.0, 9.0, 10.0...) with the newest SDK of each */
export const RELEASES_INDEX_URL = 'https://builds.dotnet.microsoft.com/dotnet/release-metadata/releases-index.json';

/** The script Microsoft documents for installing the SDK without admin rights: https://learn.microsoft.com/dotnet/core/tools/dotnet-install-script */
export const INSTALL_SCRIPT_URL = 'https://dot.net/v1/dotnet-install.sh';

/** Where the install script puts the SDK by default, and where global tools go (~/.dotnet/tools) */
export const DOTNET_ROOT = path.join(os.homedir(), '.dotnet');
export const DOTNET_BIN = path.join(DOTNET_ROOT, 'dotnet');

/** The lines added to the shell startup file so `dotnet` and global tools are on PATH */
export const DOTNET_ROOT_LINE = 'export DOTNET_ROOT="$HOME/.dotnet"';
export const DOTNET_PATH_LINE = 'export PATH="$DOTNET_ROOT:$DOTNET_ROOT/tools:$PATH"';
export const TELEMETRY_LINE = 'export DOTNET_CLI_TELEMETRY_OPTOUT=1';

export const DOTNET_ROOT_REGEX = /^\s*export\s+DOTNET_ROOT=["']?\$HOME\/\.dotnet["']?\s*$/m;
export const DOTNET_PATH_REGEX = /^\s*export\s+PATH=["']?\$DOTNET_ROOT:\$DOTNET_ROOT\/tools:\$PATH["']?\s*$/m;
export const TELEMETRY_REGEX = /^\s*export\s+DOTNET_CLI_TELEMETRY_OPTOUT=(?:1|true|yes)\s*$/im;

/** Environment for the commands Codify runs: no first run banner, no telemetry for Codify's own calls */
export const DOTNET_ENV = {
  DOTNET_ROOT,
  DOTNET_NOLOGO: '1',
  DOTNET_CLI_TELEMETRY_OPTOUT: '1',
};

export interface ReleaseChannel {
  'channel-version': string;
  'latest-sdk': string;
  'release-type': string;
  'support-phase': string;
}

/**
 * The newest SDK a keyword points to, from the releases index. `latest` is the newest channel that is released
 * (previews and release candidates are skipped), `lts` the newest of those with long term support.
 */
export function pickSdk(channels: ReleaseChannel[], alias: 'latest' | 'lts'): null | string {
  const released = channels
    .filter((c) => c['support-phase'] === 'active' || c['support-phase'] === 'maintenance')
    .filter((c) => alias === 'latest' || c['release-type'] === 'lts')
    .filter((c) => /^\d+\.\d+\.\d+$/.test(c['latest-sdk']))
    .sort((a, b) => compareVersions(b['channel-version'], a['channel-version']));

  return released[0]?.['latest-sdk'] ?? null;
}

/** Every channel's newest SDK, newest first. For completions. */
export function sdkVersionsFromIndex(channels: ReleaseChannel[]): string[] {
  return channels
    .filter((c) => /^\d+\.\d+\.\d+$/.test(c['latest-sdk']))
    .sort((a, b) => compareVersions(b['channel-version'], a['channel-version']))
    .map((c) => c['latest-sdk']);
}

/** `dotnet --list-sdks` prints "9.0.101 [/home/ada/.dotnet/sdk]" per SDK. Previews are kept: they are installed. */
export function parseListSdks(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => /^\s*(\d+\.\d+\.\d+(?:-[\w.]+)?)\s+\[/.exec(line)?.[1])
    .filter((v): v is string => Boolean(v));
}

/**
 * What to pass to dotnet-install.sh for a version from the config: a channel for "8" or "8.0" (its newest SDK), an exact
 * version for "8.0.404".
 */
export function installArgs(version: string): string[] {
  if (/^\d+$/.test(version)) {
    return ['--channel', `${version}.0`];
  }

  if (/^\d+\.\d+$/.test(version)) {
    return ['--channel', version];
  }

  return ['--version', version];
}

/** "8" and "8.0" match the newest installed 8.0.x SDK, "8.0.404" only itself */
export function matchSdk(desired: string, installed: string[]): null | string {
  return matchVersionPrefix(desired, installed);
}

/**
 * `dotnet tool list -g` prints a table:
 *   Package Id      Version      Commands
 *   -------------------------------------
 *   dotnet-ef       9.0.0        dotnet-ef
 * Package ids are case insensitive and printed in lowercase.
 */
export function parseToolList(output: string): string[] {
  const lines = output.split(/\r?\n/);
  const separator = lines.findIndex((l) => /^-{5,}/.test(l.trim()));
  if (separator === -1) {
    return [];
  }

  return lines
    .slice(separator + 1)
    .map((l) => l.trim().split(/\s+/)[0])
    .filter(Boolean)
    .map((id) => id.toLowerCase());
}

/** NuGet package ids: letters, digits, dots, dashes and underscores */
export const TOOL_ID_REGEX = /^[\w.-]+$/;
