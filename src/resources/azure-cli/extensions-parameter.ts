import { ArrayStatefulParameter, Plan, SpawnStatus, getPty } from '@codifycli/plugin-core';

import { shellArg } from '../../utils/shell-escape.js';
import type { AzureCliConfig } from './azure-cli.js';
import { AZ_ENV, parseExtensionNames } from './azure-cli-utils.js';

export class AzureCliExtensionsParameter extends ArrayStatefulParameter<AzureCliConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: (desired: string, current: string) => desired.toLowerCase() === current.toLowerCase(),
    };
  }

  async refresh(): Promise<string[] | null> {
    const { status, data } = await getPty().spawnSafe('az extension list -o json --only-show-errors', { interactive: true, env: AZ_ENV });
    return status === SpawnStatus.SUCCESS ? parseExtensionNames(data) : [];
  }

  async addItem(extension: string, _plan: Plan<AzureCliConfig>): Promise<void> {
    // --yes accepts installing preview extensions without asking
    const { status, data } = await getPty().spawnSafe(
      `az extension add --name ${shellArg(extension)} --yes --only-show-errors`,
      { interactive: true, env: AZ_ENV },
    );

    if (status !== SpawnStatus.SUCCESS) {
      throw new Error(`Unable to add the Azure CLI extension ${extension}. az extension list-available --output table shows the ones that exist.\n${data.trim()}`);
    }
  }

  async removeItem(extension: string, _plan: Plan<AzureCliConfig>): Promise<void> {
    await getPty().spawn(`az extension remove --name ${shellArg(extension)} --only-show-errors`, { interactive: true, env: AZ_ENV });
  }
}
