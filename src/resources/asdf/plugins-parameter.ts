import { ArrayStatefulParameter, getPty, Plan, SpawnStatus, StatefulParameter } from '@codifycli/plugin-core';

import { AsdfConfig } from './asdf.js';
import { shellArg } from '../../utils/shell-escape.js';

export class AsdfPluginsParameter extends ArrayStatefulParameter<AsdfConfig, string> {
  async refresh(desired: null | string[]): Promise<null | string[]> {
    const $ = getPty();

    const plugins = await $.spawnSafe('asdf plugin list')
    if (plugins.status === SpawnStatus.ERROR) {
      return null;
    }

    return plugins
      .data
      .split(/\n/)
      .filter(Boolean);
  }

  async addItem(item: string, plan: Plan<AsdfConfig>): Promise<void> {
    const pty = getPty();
    await pty.spawn(`asdf plugin add ${shellArg(item)}`, { interactive: true });
  }

  async removeItem(item: string, plan: Plan<AsdfConfig>): Promise<void> {
    const pty = getPty();
    await pty.spawn(`asdf plugin remove ${shellArg(item)}`, { interactive: true });
  }
}
