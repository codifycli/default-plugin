import { ArrayStatefulParameter, Plan, getPty } from '@codifycli/plugin-core';

import { scoopExport } from './scoop-export.js';
import { ScoopConfig } from './scoop.js';
import { appInstallCommand, appUninstallCommand, appsLikeDesired, isSameApp } from './scoop-utils.js';

export class ScoopAppsParameter extends ArrayStatefulParameter<ScoopConfig, string> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: isSameApp,
    };
  }

  async refresh(desired: string[] | null): Promise<string[] | null> {
    const { apps } = await scoopExport();
    const installed = appsLikeDesired(apps, desired);
    return installed.length > 0 ? installed : null;
  }

  async addItem(app: string, _plan: Plan<ScoopConfig>): Promise<void> {
    await getPty().spawn(appInstallCommand(app), { interactive: true });
  }

  async removeItem(app: string, _plan: Plan<ScoopConfig>): Promise<void> {
    await getPty().spawn(appUninstallCommand(app), { interactive: true });
  }
}
