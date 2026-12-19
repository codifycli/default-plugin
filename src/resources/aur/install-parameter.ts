import { PackageManager, ParameterSetting, Plan, SpawnStatus, StatefulParameter, Utils, getPty } from '@codifycli/plugin-core';

import { AurConfig } from './aur.js';
import { AurHelper, assertArch, assertNotRoot, helperInstallCommand } from './aur-helper.js';

/** The names in `pacman -Qqm` output: the installed packages that aren't from the repositories (AUR builds). */
export function parseForeignPackages(output: string): Set<string> {
  return new Set(output.split('\n').map((l) => l.trim()).filter(Boolean));
}

export class AurInstallParameter extends StatefulParameter<AurConfig, string[]> {

  getSettings(): ParameterSetting {
    return {
      type: 'array',
    }
  }

  async refresh(desired: string[] | null, _config: Partial<AurConfig>): Promise<string[] | null> {
    const $ = getPty();
    // -m: foreign packages, the ones no configured repository has. AUR packages are installed that way.
    const { data, status } = await $.spawnSafe('pacman -Qqm');
    if (status === SpawnStatus.ERROR) {
      return null;
    }

    const installed = parseForeignPackages(data);
    const result = (desired ?? []).filter((d) => installed.has(d));
    return result.length > 0 ? result : null;
  }

  async add(valueToAdd: string[], plan: Plan<AurConfig>): Promise<void> {
    await this.install(valueToAdd, plan);
  }

  async modify(newValue: string[], previousValue: string[], plan: Plan<AurConfig>): Promise<void> {
    await this.uninstall(previousValue.filter((p) => !newValue.includes(p)));
    await this.install(newValue.filter((n) => !previousValue.includes(n)), plan);
  }

  async remove(valueToRemove: string[], _plan: Plan<AurConfig>): Promise<void> {
    await this.uninstall(valueToRemove);
  }

  private async install(packages: string[], plan: Plan<AurConfig>): Promise<void> {
    if (packages.length === 0) {
      return;
    }

    assertArch();
    assertNotRoot();

    const helper: AurHelper = plan.desiredConfig?.helper ?? 'yay';
    const $ = getPty();
    await $.spawn(helperInstallCommand(helper, packages), { interactive: true, stdin: true });
  }

  /** AUR packages are installed with pacman like any other, so pacman removes them (no helper needed). */
  private async uninstall(packages: string[]): Promise<void> {
    if (packages.length === 0) {
      return;
    }

    await Utils.uninstallViaPkgMgr(packages.join(' '), undefined, PackageManager.PACMAN);
  }
}
