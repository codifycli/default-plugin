import { ArrayStatefulParameter, Plan, SpawnStatus, getPty } from '@codifycli/plugin-core';

import { shellArg } from '../../../utils/shell-escape.js';
import type { BunConfig } from './bun.js';
import { packageName, parseGlobalPackages } from './bun-utils.js';

/** Packages installed with `bun add -g`. Their commands land in ~/.bun/bin, which is on PATH. */
export class BunGlobalPackagesParameter extends ArrayStatefulParameter<BunConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: (desired: string, current: string) => desired === current || packageName(desired) === current,
      filterInStatelessMode: (desired: string[], current: string[]) =>
        current.filter((c) => desired.some((d) => packageName(d) === packageName(c))),
    };
  }

  async refresh(desired: null | string[]): Promise<null | string[]> {
    const $ = getPty();
    // Fails when nothing was installed globally yet (no package.json in ~/.bun/install/global)
    const { status, data } = await $.spawnSafe('bun pm ls -g', { interactive: true });
    if (status !== SpawnStatus.SUCCESS) {
      return [];
    }

    return parseGlobalPackages(data).map(({ name, version }) =>
      // A pinned entry (typescript@5.7.2) is compared with the installed version
      desired?.some((d) => d !== packageName(d) && packageName(d) === name) ? `${name}@${version}` : name);
  }

  async addItem(item: string, _plan: Plan<BunConfig>): Promise<void> {
    await getPty().spawn(`bun add -g ${shellArg(item)}`, { interactive: true });
  }

  async removeItem(item: string, _plan: Plan<BunConfig>): Promise<void> {
    await getPty().spawn(`bun remove -g ${shellArg(packageName(item))}`, { interactive: true });
  }
}
