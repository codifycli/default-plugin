import { ArrayStatefulParameter, Plan, getPty, requestReboot } from '@codifycli/plugin-core';

import { WindowsFeaturesConfig } from './windows-features.js';
import {
  disableFeatureScript,
  enableFeatureScript,
  isSameFeature,
  listEnabledFeaturesScript,
  parseFeatureList,
  restartNeeded,
} from './features-utils.js';

export class WindowsFeaturesParameter extends ArrayStatefulParameter<WindowsFeaturesConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: isSameFeature,
    };
  }

  async refresh(desired: string[] | null): Promise<string[] | null> {
    const { data, exitCode } = await getPty().spawnSafe(listEnabledFeaturesScript());
    if (exitCode !== 0) {
      throw new Error(`Unable to list the optional features of Windows:\n${data}`);
    }

    const enabled = parseFeatureList(data)
      .map((name) => desired?.find((wanted) => isSameFeature(wanted, name)) ?? name);
    return enabled.length > 0 ? enabled : null;
  }

  async addItem(name: string, _plan: Plan<WindowsFeaturesConfig>): Promise<void> {
    const { data } = await getPty().spawn(enableFeatureScript(name), { requiresRoot: true });
    if (restartNeeded(data)) {
      requestReboot(`Windows needs a restart to finish turning on ${name}.`);
    }
  }

  async removeItem(name: string, _plan: Plan<WindowsFeaturesConfig>): Promise<void> {
    const { data } = await getPty().spawn(disableFeatureScript(name), { requiresRoot: true });
    if (restartNeeded(data)) {
      requestReboot(`Windows needs a restart to finish turning off ${name}.`);
    }
  }
}
