import { ArrayStatefulParameter, Plan, SpawnStatus, getPty } from '@codifycli/plugin-core';

import { shellArg } from '../../utils/shell-escape.js';
import type { NixConfig } from './nix.js';
import { NIX_BIN, normalizePackage, parseProfileList, toInstallable } from './nix-utils.js';

/** Packages in the user's Nix profile (`nix profile install`), the Nix version of `brew install` */
export class NixPackagesParameter extends ArrayStatefulParameter<NixConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: (desired: string, current: string) => normalizePackage(desired) === normalizePackage(current),
    };
  }

  async refresh(_desired: string[] | null): Promise<string[] | null> {
    return (await listProfile()).map((e) => e.id);
  }

  async addItem(item: string, _plan: Plan<NixConfig>): Promise<void> {
    await getPty().spawn(`${NIX_BIN} profile install ${shellArg(toInstallable(item))}`, { interactive: true });
  }

  async removeItem(item: string, _plan: Plan<NixConfig>): Promise<void> {
    const element = (await listProfile()).find((e) => e.id === normalizePackage(item));
    if (!element) {
      return;
    }

    await getPty().spawn(`${NIX_BIN} profile remove ${shellArg(element.name)}`, { interactive: true });
  }
}

async function listProfile() {
  const { data, status } = await getPty().spawnSafe(`${NIX_BIN} profile list --json`);
  if (status !== SpawnStatus.SUCCESS) {
    return [];
  }

  try {
    return parseProfileList(data);
  } catch {
    return [];
  }
}
