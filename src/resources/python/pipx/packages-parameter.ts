import { ArrayStatefulParameter, ParameterSetting, Plan, getPty } from '@codifycli/plugin-core';

import { spawnToFile } from '../../../utils/spawn-to-file.js';
import type { PipxConfig } from './pipx.js';
import {
  PipxPackage,
  injectCommand,
  installCommand,
  isSamePackage,
  packageName,
  parsePipxList,
  toConfigItems,
  uninstallCommand,
} from './pipx-utils.js';

/**
 * Apps installed with pipx install, each in its own virtual environment. In the default (declarative) mode only the
 * listed packages are managed: other apps installed with pipx are left alone.
 */
export class PipxPackagesParameter extends ArrayStatefulParameter<PipxConfig, PipxPackage> {
  override getSettings(): ParameterSetting {
    return {
      type: 'array',
      isElementEqual: (desired: PipxPackage, current: PipxPackage) => isSamePackage(desired, current),
      filterInStatelessMode: (desired: PipxPackage[], current: PipxPackage[]) =>
        current.filter((c) => desired.some((d) => packageName(d) === packageName(c))),
    };
  }

  override async refresh(desired: PipxPackage[] | null): Promise<PipxPackage[] | null> {
    const installed = await listInstalled();
    return installed === null ? null : toConfigItems(installed, desired);
  }

  override async addItem(item: PipxPackage): Promise<void> {
    const $ = getPty();
    const name = packageName(item);

    // A package whose options changed is installed again from scratch, so injected packages it no longer lists go
    const installed = await listInstalled();
    if (installed?.some((pkg) => pkg.name === name)) {
      await $.spawn(uninstallCommand(item), { interactive: true });
    }

    await $.spawn(installCommand(item), { interactive: true });
    const inject = injectCommand(item);
    if (inject) {
      await $.spawn(inject, { interactive: true });
    }
  }

  override async removeItem(item: PipxPackage, plan: Plan<PipxConfig>): Promise<void> {
    // Changing a package's options removes the old entry and adds the new one: addItem reinstalls it, so don't
    // uninstall a package the config still lists
    const stillWanted = (plan.desiredConfig?.packages ?? []).some((wanted) => packageName(wanted) === packageName(item));
    if (stillWanted && plan.desiredConfig !== null) {
      return;
    }

    await getPty().spawnSafe(uninstallCommand(item), { interactive: true });
  }
}

/**
 * pipx list exits with 1 when one of its environments has a problem (one made by a newer pipx, or whose Python was
 * removed), but still prints the JSON for all of them, so the output counts and not the exit code.
 */
async function listInstalled() {
  const { data } = await spawnToFile('pipx list --json', { interactive: true });
  return parsePipxList(data);
}
