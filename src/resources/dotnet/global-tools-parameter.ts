import { ArrayStatefulParameter, ParameterSetting, getPty, SpawnStatus } from '@codifycli/plugin-core';

import { shellArg } from '../../utils/shell-escape.js';
import { DOTNET_BIN, DOTNET_ENV, parseToolList } from './dotnet-utils.js';
import type { DotnetConfig } from './dotnet.js';

/**
 * .NET global tools (`dotnet tool install -g`), such as dotnet-ef for Entity Framework migrations. They are installed
 * in ~/.dotnet/tools. Only the listed tools are managed.
 */
export class DotnetGlobalToolsParameter extends ArrayStatefulParameter<DotnetConfig, string> {
  override getSettings(): ParameterSetting {
    return {
      type: 'array',
      // Package ids are case insensitive, and dotnet prints them in lowercase
      isElementEqual: (desired: string, current: string) => desired.toLowerCase() === current.toLowerCase(),
    };
  }

  override async refresh(): Promise<null | string[]> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe(`${shellArg(DOTNET_BIN)} tool list -g`, { interactive: true, env: DOTNET_ENV });
    return status === SpawnStatus.SUCCESS ? parseToolList(data) : null;
  }

  override async addItem(item: string): Promise<void> {
    const $ = getPty();
    await $.spawn(`${shellArg(DOTNET_BIN)} tool install -g ${shellArg(item)}`, { interactive: true, env: DOTNET_ENV });
  }

  override async removeItem(item: string): Promise<void> {
    const $ = getPty();
    await $.spawn(`${shellArg(DOTNET_BIN)} tool uninstall -g ${shellArg(item)}`, { interactive: true, env: DOTNET_ENV });
  }
}
