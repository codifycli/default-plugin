import { getPty, SpawnStatus } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { runInstallScript } from '../../utils/download.js';
import { shellArg } from '../../utils/shell-escape.js';
import { VersionAlias, newestVersion } from '../../utils/version-aliases.js';
import { VersionsParameter } from '../../utils/versions-parameter.js';
import {
  DOTNET_BIN,
  DOTNET_ENV,
  DOTNET_ROOT,
  INSTALL_SCRIPT_URL,
  RELEASES_INDEX_URL,
  ReleaseChannel,
  installArgs,
  matchSdk,
  parseListSdks,
  pickSdk,
} from './dotnet-utils.js';
import type { DotnetConfig } from './dotnet.js';

export class DotnetSdkVersionsParameter extends VersionsParameter<DotnetConfig> {
  protected readonly supportedAliases = ['latest', 'lts'] as const;

  constructor() {
    super('sdkVersions');
  }

  protected async listInstalled(): Promise<null | string[]> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe(`${shellArg(DOTNET_BIN)} --list-sdks`, { interactive: true, env: DOTNET_ENV });
    return status === SpawnStatus.SUCCESS ? parseListSdks(data) : null;
  }

  protected async resolveAlias(alias: VersionAlias, installed: string[]): Promise<null | string> {
    try {
      const response = await fetch(RELEASES_INDEX_URL);
      if (response.ok) {
        const index = await response.json() as { 'releases-index': ReleaseChannel[] };
        const version = pickSdk(index['releases-index'] ?? [], alias);
        if (version) {
          return version;
        }
      }
    } catch {
      // Offline: fall back to what's installed
    }

    return newestVersion(installed, (v) => /^\d+\.\d+\.\d+$/.test(v));
  }

  protected override async matchInstalled(desired: string, installed: string[]): Promise<null | string> {
    return matchSdk(desired, installed);
  }

  protected async installVersion(version: string): Promise<void> {
    await runInstallScript(INSTALL_SCRIPT_URL, {
      shell: 'bash',
      args: [...installArgs(version), '--install-dir', DOTNET_ROOT, '--no-path'],
      env: DOTNET_ENV,
    });
  }

  /**
   * The install script has no uninstall: Microsoft's instructions are to delete the SDK's folder. The runtime that came
   * with it stays in ~/.dotnet/shared, since other SDKs and apps may use it.
   */
  protected async uninstallVersion(version: string): Promise<void> {
    if (!/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(version)) {
      throw new Error(`Refusing to remove the .NET SDK folder for "${version}": not a version`);
    }

    await fs.rm(path.join(DOTNET_ROOT, 'sdk', version), { recursive: true, force: true });
  }
}
