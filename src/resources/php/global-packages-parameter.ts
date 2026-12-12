import { ArrayStatefulParameter, Plan, SpawnStatus, getPty } from '@codifycli/plugin-core';

import { shellArg } from '../../utils/shell-escape.js';
import { COMPOSER_ENV, addComposerBinToPath, isComposerInstalled } from './composer.js';
import type { PhpConfig } from './php.js';
import { composerPackageName, parseComposerShow } from './php-utils.js';

export class GlobalPackagesParameter extends ArrayStatefulParameter<PhpConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      // "laravel/installer:^5" is the package laravel/installer
      isElementEqual: (desired: string, current: string) => composerPackageName(desired) === composerPackageName(current),
    };
  }

  async refresh(_desired: string[] | null): Promise<string[] | null> {
    if (!(await isComposerInstalled())) {
      return [];
    }

    // Without a global composer.json (nothing installed yet) Composer exits with an error: nothing is installed
    const { data, status } = await getPty().spawnSafe('composer global show --direct --format=json', {
      interactive: true,
      env: COMPOSER_ENV,
    });
    return status === SpawnStatus.SUCCESS ? parseComposerShow(data) : [];
  }

  async addItem(item: string, _plan: Plan<PhpConfig>): Promise<void> {
    if (!(await isComposerInstalled())) {
      throw new Error(`Composer isn't installed, so ${item} can't be installed. Set composer to true (or leave it out).`);
    }

    await getPty().spawn(`composer global require ${shellArg(item)}`, { interactive: true, env: COMPOSER_ENV });
    await addComposerBinToPath();
  }

  async removeItem(item: string, _plan: Plan<PhpConfig>): Promise<void> {
    await getPty().spawn(`composer global remove ${shellArg(composerPackageName(item))}`, {
      interactive: true,
      env: COMPOSER_ENV,
    });
  }
}
