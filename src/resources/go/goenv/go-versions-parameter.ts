import { getPty, SpawnStatus } from '@codifycli/plugin-core';

import { isStableVersion, newestVersion } from '../../../utils/version-aliases.js';
import { spawnToFile } from '../../../utils/spawn-to-file.js';
import { VersionsParameter } from '../../../utils/versions-parameter.js';
import { goenvCommands } from './goenv-cli.js';
import { GoenvConfig } from './goenv.js';

export class GoVersionsParameter extends VersionsParameter<GoenvConfig> {
  protected readonly supportedAliases = ['latest'] as const;

  constructor() {
    super('goVersions');
  }

  protected async listInstalled(): Promise<string[]> {
    const $ = getPty();
    const { listInstalled } = await goenvCommands();
    const { data } = await $.spawnSafe(listInstalled, { interactive: true });
    return parseLines(data);
  }

  // `goenv install --list` prints every release goenv knows about, including betas and release candidates
  // (1.23rc1), which isStableVersion filters out. Falls back to the newest installed version.
  protected async resolveAlias(_alias: unknown, installed: string[]): Promise<null | string> {
    // Through a file: the newest releases come last in a long list, which an apply's terminal can cut off
    const { data, status } = await spawnToFile('goenv install --list', { interactive: true });
    const available = status === SpawnStatus.SUCCESS ? parseLines(data) : [];

    return newestVersion(available, isStableVersion) ?? newestVersion(installed, isStableVersion);
  }

  protected async installVersion(version: string): Promise<void> {
    const $ = getPty();
    const { install } = await goenvCommands();
    await $.spawn(install(version), { interactive: true });
  }

  protected async uninstallVersion(version: string): Promise<void> {
    const $ = getPty();
    const { uninstall } = await goenvCommands();
    await $.spawn(uninstall(version), { interactive: true });
  }
}

function parseLines(output: string): string[] {
  return output
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}
