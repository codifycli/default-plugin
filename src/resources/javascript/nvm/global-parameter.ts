import { getPty, SpawnStatus } from '@codifycli/plugin-core';

import { GlobalVersionParameter } from '../../../utils/global-version-parameter.js';
import { NvmNodeVersionsParameter } from './node-versions-parameter.js';
import { NvmConfig } from './nvm.js';
import { shellArg } from '../../../utils/shell-escape.js';

// Requires whitespace or end of line after the version so prereleases (v27.0.0-alpha.0) never match
const VERSION_REGEX = /v?(\d+\.\d+\.\d+)(?=\s|$)/m;

/**
 * Reads the default version from `nvm ls default --no-colors` ("->     v22.11.0 *"). The output can hold other lines:
 * newer nvm releases run `tput -T "$TERM" colors` even with --no-colors, and Codify's refresh shell has a TERM tput
 * doesn't know, so it prints `tput: unknown terminal "..."` first.
 */
export function parseNvmLsDefault(output: string): null | string {
  const version = output.match(VERSION_REGEX)?.[1];
  if (version) {
    return version;
  }

  return /->\s*system\b/.test(output) ? 'system' : null;
}

export class NvmGlobalParameter extends GlobalVersionParameter<NvmConfig> {
  constructor() {
    super(new NvmNodeVersionsParameter());
  }

  protected async readGlobal(): Promise<null | string> {
    const $ = getPty();
    const { data, status } = await $.spawnSafe('nvm ls default --no-colors', { interactive: true });
    if (status === SpawnStatus.ERROR) {
      return null;
    }

    return parseNvmLsDefault(data);
  }

  protected async setGlobal(version: string): Promise<void> {
    const $ = getPty();
    await $.spawn(`nvm alias default ${shellArg(version)}`, { interactive: true });
  }

  override async remove(valueToRemove: string): Promise<void> {
    console.warn(`Nvm does not allow removing the global default. NodeJS will still be ${valueToRemove}. Skipping...`);
  }
}
