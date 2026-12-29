import { getPty, ParameterSetting, Plan, StatefulParameter } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg, shellArgs } from '../../../utils/shell-escape.js';
import {
  CondaEnvironment,
  describeEnvironment,
  InstalledPackage,
  isEnvironmentEqual,
  missingPackages,
  parsePackageRecord,
  parseRequestedPackages,
} from './conda-utils.js';
import { requireConda } from './conda-directory.js';
import type { CondaConfig } from './conda.js';

/**
 * Environments are read from their folders instead of `conda env list` and `conda list`, which take a second or more
 * for every environment.
 */
export class EnvironmentsParameter extends StatefulParameter<CondaConfig, CondaEnvironment[]> {
  getSettings(): ParameterSetting {
    return {
      type: 'array',
      itemType: 'object',
      isElementEqual: (desired, current) => isEnvironmentEqual(desired as CondaEnvironment, current as CondaEnvironment),
      filterInStatelessMode: (desired, current) => (current as CondaEnvironment[])
        .filter((c) => (desired as CondaEnvironment[]).some((d) => d.name === c.name)),
    };
  }

  override async refresh(desired: CondaEnvironment[] | null): Promise<CondaEnvironment[] | null> {
    const environments: CondaEnvironment[] = [];
    for (const [name, directory] of await findEnvironments()) {
      const declared = desired?.find((d) => d.name === name);
      environments.push(declared
        ? describeEnvironment(name, await installedPackages(directory), declared)
        : { name, packages: await requestedPackages(directory) });
    }

    return environments.length > 0 ? environments : null;
  }

  async add(environments: CondaEnvironment[]): Promise<void> {
    await this.apply(environments, []);
  }

  async modify(newValue: CondaEnvironment[], previousValue: CondaEnvironment[], _plan: Plan<CondaConfig>): Promise<void> {
    await this.apply(newValue, previousValue);
    await this.remove(previousValue.filter((p) => !newValue.some((n) => n.name === p.name)));
  }

  async remove(environments: CondaEnvironment[]): Promise<void> {
    const conda = await requireConda();
    for (const { name } of environments) {
      await getPty().spawn(`${shellArg(conda)} env remove --yes --quiet --name ${shellArg(name)}`);
    }
  }

  private async apply(environments: CondaEnvironment[], existing: CondaEnvironment[]): Promise<void> {
    const conda = await requireConda();
    for (const environment of environments) {
      const current = existing.find((e) => e.name === environment.name);
      const packages = missingPackages(environment, current);
      if (current && packages.length === 0) continue;

      // Every -c goes in front of the configured channels (conda-forge), the first one with the highest priority
      const channels = (environment.channels ?? []).map((channel) => `--channel ${shellArg(channel)}`);
      const command = [
        shellArg(conda), current ? 'install' : 'create', '--yes', '--quiet', `--name ${shellArg(environment.name)}`,
        ...channels, shellArgs(packages),
      ];
      await getPty().spawn(command.join(' ').trim());
    }
  }
}

/** Named environments and their folders. base, which holds conda itself, isn't one of them. */
async function findEnvironments(): Promise<Map<string, string>> {
  const base = path.dirname(path.dirname(await requireConda()));
  const environments = new Map<string, string>();
  // conda falls back to ~/.conda/envs when it's installed in a folder the user can't write to
  for (const parent of [path.join(base, 'envs'), path.join(os.homedir(), '.conda', 'envs')]) {
    const names = await fs.readdir(parent).catch(() => [] as string[]);
    for (const name of names) {
      const directory = path.join(parent, name);
      if (!environments.has(name) && await fs.stat(path.join(directory, 'conda-meta', 'history')).catch(() => null)) {
        environments.set(name, directory);
      }
    }
  }

  return environments;
}

async function installedPackages(directory: string): Promise<InstalledPackage[]> {
  const records = await fs.readdir(path.join(directory, 'conda-meta')).catch(() => [] as string[]);
  return records.map((record) => parsePackageRecord(record)).filter((p) => p !== undefined);
}

async function requestedPackages(directory: string): Promise<string[]> {
  return parseRequestedPackages(await fs.readFile(path.join(directory, 'conda-meta', 'history'), 'utf8'));
}
