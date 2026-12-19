import { ArrayStatefulParameter, Plan, SpawnStatus, getPty } from '@codifycli/plugin-core';

import { shellArg } from '../../../utils/shell-escape.js';
import { parseEnabledAddons } from '../kubernetes-utils.js';
import type { MinikubeConfig } from './minikube.js';

export class MinikubeAddonsParameter extends ArrayStatefulParameter<MinikubeConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: (desired: string, current: string) => desired.toLowerCase() === current.toLowerCase(),
    };
  }

  async refresh(): Promise<string[] | null> {
    // Reads the cluster's saved config, so it also answers while the cluster is stopped. Fails when there is no cluster.
    const { status, data } = await getPty().spawnSafe('minikube addons list -o json', { interactive: true });
    return status === SpawnStatus.SUCCESS ? parseEnabledAddons(data) : [];
  }

  async addItem(addon: string, _plan: Plan<MinikubeConfig>): Promise<void> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe(`minikube addons enable ${shellArg(addon)}`, { interactive: true });
    if (status !== SpawnStatus.SUCCESS) {
      if (/not a valid addon|could not find addon/i.test(data)) {
        throw new Error(`minikube has no addon named "${addon}". minikube addons list shows the ones it has.`);
      }

      throw new Error(`Unable to enable the ${addon} addon. Addons need a running cluster (start: true).\n${data.trim()}`);
    }
  }

  async removeItem(addon: string, _plan: Plan<MinikubeConfig>): Promise<void> {
    await getPty().spawn(`minikube addons disable ${shellArg(addon)}`, { interactive: true });
  }
}
