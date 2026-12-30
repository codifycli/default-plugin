import { getPty, SpawnStatus } from '@codifycli/plugin-core';

import { isStableVersion } from '../../../utils/version-aliases.js';
import { VersionsParameter } from '../../../utils/versions-parameter.js';
import { pythonBuildEnv } from './openssl-3.js';
import { PyenvConfig } from './pyenv.js';
import { shellArg } from '../../../utils/shell-escape.js';

export class PythonVersionsParameter extends VersionsParameter<PyenvConfig> {
  protected readonly supportedAliases = ['latest'] as const;

  constructor() {
    super('pythonVersions');
  }

  protected async listInstalled(): Promise<string[]> {
    const $ = getPty();
    const { data } = await $.spawnSafe('pyenv versions --bare --skip-aliases --skip-envs', { interactive: true });

    return data.split(/\n/)
      .map((l) => l.trim())
      .filter(Boolean);
  }

  // pyenv does its own prefix resolution (3 -> 3.12.2), so defer to `pyenv latest`.
  protected async matchInstalled(desired: string): Promise<null | string> {
    return this.pyenvLatest(desired);
  }

  // `-k` resolves against the versions pyenv knows how to build (local definitions, no network needed).
  // Falls back to the newest installed CPython.
  protected async resolveAlias(): Promise<null | string> {
    return (await this.pyenvLatest('3', true)) ?? this.pyenvLatest('3');
  }

  protected async installVersion(version: string): Promise<void> {
    const $ = getPty();
    const env = await pythonBuildEnv(version);
    await $.spawn(`pyenv install ${shellArg(version)} -s`, { interactive: true, ...(env ? { env } : {}) });
  }

  protected async uninstallVersion(version: string): Promise<void> {
    const $ = getPty();
    await $.spawn(`pyenv uninstall -f ${shellArg(version)}`, { interactive: true });
  }

  private async pyenvLatest(prefix: string, known = false): Promise<null | string> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe(`pyenv latest ${known ? '-k ' : ''}${shellArg(prefix)}`, { interactive: true });
    if (status !== SpawnStatus.SUCCESS) {
      return null;
    }

    const version = data.trim();
    // Guard against anything other than a plain CPython release (ex: free threaded 3.13.0t) for the keyword
    return version && (!known || isStableVersion(version)) ? version : null;
  }
}
