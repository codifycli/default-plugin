import { ParameterSetting, Plan, SpawnStatus, StatefulParameter, getPty } from '@codifycli/plugin-core';

import { shellArgs } from '../../utils/shell-escape.js';
import { PacmanConfig } from './pacman.js';

/** The names in `pacman -Qq` output: one installed package per line. */
export function parseInstalledPackages(output: string): Set<string> {
  return new Set(output.split('\n').map((l) => l.trim()).filter(Boolean));
}

/** pacman's database lock is held by another pacman (or a pamac/octopi update running in the background). */
export function isLockError(output: string): boolean {
  return output.includes('unable to lock database');
}

export class PacmanInstallParameter extends StatefulParameter<PacmanConfig, string[]> {

  getSettings(): ParameterSetting {
    return {
      type: 'array',
    }
  }

  async refresh(desired: string[] | null, _config: Partial<PacmanConfig>): Promise<string[] | null> {
    const $ = getPty();
    // -Q lists the installed packages; -q only their names. Packages installed as another package's provider
    // (ex: "jdk-openjdk" for "java-runtime") are listed under their own name.
    const { data, status } = await $.spawnSafe('pacman -Qq');
    if (status === SpawnStatus.ERROR || !data) {
      return null;
    }

    const installed = parseInstalledPackages(data);
    const result = (desired ?? []).filter((d) => installed.has(d));
    return result.length > 0 ? result : null;
  }

  async add(valueToAdd: string[], plan: Plan<PacmanConfig>): Promise<void> {
    await this.install(valueToAdd, plan);
  }

  async modify(newValue: string[], previousValue: string[], plan: Plan<PacmanConfig>): Promise<void> {
    const valuesToAdd = newValue.filter((n) => !previousValue.includes(n));
    const valuesToRemove = previousValue.filter((p) => !newValue.includes(p));

    await this.uninstall(valuesToRemove);
    await this.install(valuesToAdd, plan);
  }

  async remove(valueToRemove: string[], _plan: Plan<PacmanConfig>): Promise<void> {
    await this.uninstall(valueToRemove);
  }

  private async install(packages: string[], plan: Plan<PacmanConfig>): Promise<void> {
    if (packages.length === 0) {
      return;
    }

    // Arch doesn't support partial upgrades (syncing the databases without upgrading, then installing): a package
    // built against newer libraries than the ones installed can break. So update means -Syu, never -Sy.
    const sync = plan.desiredConfig?.update === false ? '-S' : '-Syu';
    await this.runPacman(`pacman ${sync} --needed --noconfirm ${shellArgs(packages)}`);
  }

  private async uninstall(packages: string[]): Promise<void> {
    if (packages.length === 0) {
      return;
    }

    // -R fails for every package when one of them isn't installed, so only pass the installed ones
    const $ = getPty();
    const { data } = await $.spawnSafe(`pacman -Qq ${shellArgs(packages)}`);
    const installed = parseInstalledPackages(data);
    const toRemove = packages.filter((p) => installed.has(p));
    if (toRemove.length === 0) {
      return;
    }

    // -s also removes the dependencies nothing else needs, like apt's auto-remove. Config files you changed are kept
    // as .pacsave files.
    await this.runPacman(`pacman -Rs --noconfirm ${shellArgs(toRemove)}`);
  }

  private async runPacman(command: string): Promise<void> {
    const $ = getPty();
    const maxLockRetries = 5;
    for (let attempt = 0; ; attempt++) {
      const { data, status } = await $.spawnSafe(command, { requiresRoot: true });
      if (status === SpawnStatus.SUCCESS) {
        return;
      }

      if (!isLockError(data) || attempt === maxLockRetries) {
        const hint = isLockError(data)
          ? '\nThe pacman database is locked by another process. If no other package manager is running, remove /var/lib/pacman/db.lck.'
          : '';
        throw new Error(`${command} failed:\n${data}${hint}`);
      }

      await new Promise((resolve) => { setTimeout(resolve, 5000 * (attempt + 1)) });
    }
  }
}
