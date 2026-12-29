import { ArrayStatefulParameter, getPty, SpawnStatus } from '@codifycli/plugin-core';

import { UvConfig } from './uv.js';
import { shellArg } from '../../../utils/shell-escape.js';

/**
 * uv tool list output example:
 *   ruff v0.4.4
 *   - ruff
 *   black v24.4.2
 *   - black
 *   - blackd
 */
export class UvToolsParameter extends ArrayStatefulParameter<UvConfig, string> {
  override async refresh(desired: string[] | null): Promise<string[] | null> {
    const $ = getPty();

    const { status, data } = await $.spawnSafe('uv tool list');
    if (status === SpawnStatus.ERROR) {
      return null;
    }

    return parseInstalledTools(data);
  }

  override async addItem(tool: string): Promise<void> {
    const $ = getPty();
    await $.spawnSafe(`uv tool install ${shellArg(tool)}`, { interactive: true });
  }

  override async removeItem(tool: string): Promise<void> {
    const $ = getPty();
    await $.spawnSafe(`uv tool uninstall ${shellArg(tool)}`, { interactive: true });
  }
}

/**
 * Tool names from the header lines (`<name> v<version>`) of `uv tool list`. The other lines are the commands of each tool
 * and messages, ex: "No tools installed" or "warning: ..."
 */
export function parseInstalledTools(output: string): string[] {
  return output
    .split('\n')
    .map((line) => line.match(/^([\w.-]+) v\d/)?.[1])
    .filter((name) => name !== undefined);
}
