import { ParameterSetting, Plan, StatefulParameter, Utils, getPty } from '@codifycli/plugin-core';

import { spawnToFile } from '../../utils/spawn-to-file.js';
import type { FlatpakConfig } from './flatpak.js';
import {
  FLATHUB_NAME,
  FLATHUB_URL,
  FlatpakApp,
  addRemoteCommand,
  appId,
  appRemote,
  installCommands,
  parseColumns,
  scopeFlag,
  uninstallCommand,
} from './flatpak-utils.js';

/** The ids of what is installed in one installation (apps and runtimes), and the remote each came from. */
export async function installedRefs(user: boolean | undefined): Promise<Map<string, string>> {
  const { data } = await spawnToFile(`flatpak list ${scopeFlag(user)} --columns=application,origin`);
  return new Map(parseColumns(data ?? '', 2).map(([id, origin]) => [id, origin]));
}

export async function remoteNames(user: boolean | undefined): Promise<Set<string>> {
  const { data } = await spawnToFile(`flatpak remotes ${scopeFlag(user)} --columns=name`);
  return new Set(parseColumns(data ?? '', 1).map(([name]) => name));
}

export class FlatpakInstallParameter extends StatefulParameter<FlatpakConfig, FlatpakApp[]> {

  getSettings(): ParameterSetting {
    return {
      type: 'array',
      isElementEqual: (a: FlatpakApp, b: FlatpakApp) => appId(a) === appId(b),
      filterInStatelessMode: (desired: FlatpakApp[], current: FlatpakApp[]) =>
        current.filter((c) => desired.some((d) => appId(d) === appId(c))),
    }
  }

  async refresh(desired: FlatpakApp[] | null, config: Partial<FlatpakConfig>): Promise<FlatpakApp[] | null> {
    const installed = await installedRefs(config.user);
    // Report each app the way the config wrote it, so a string stays a string and an object keeps its remote
    const result = (desired ?? []).filter((d) => installed.has(appId(d)));
    return result.length > 0 ? result : null;
  }

  async add(valueToAdd: FlatpakApp[], plan: Plan<FlatpakConfig>): Promise<void> {
    await this.install(valueToAdd, plan);
  }

  async modify(newValue: FlatpakApp[], previousValue: FlatpakApp[], plan: Plan<FlatpakConfig>): Promise<void> {
    const toAdd = newValue.filter((n) => !previousValue.some((p) => appId(p) === appId(n)));
    const toRemove = previousValue.filter((p) => !newValue.some((n) => appId(n) === appId(p)));

    await this.uninstall(toRemove, plan);
    await this.install(toAdd, plan);
  }

  async remove(valueToRemove: FlatpakApp[], plan: Plan<FlatpakConfig>): Promise<void> {
    await this.uninstall(valueToRemove, plan);
  }

  private async install(apps: FlatpakApp[], plan: Plan<FlatpakConfig>): Promise<void> {
    if (apps.length === 0) {
      return;
    }

    const user = isUser(plan);
    const $ = getPty();

    // Apps without a remote come from Flathub, which distributions like Ubuntu and Debian don't add on their own
    if (apps.some((a) => appRemote(a) === FLATHUB_NAME) && !(await remoteNames(user)).has(FLATHUB_NAME)) {
      await $.spawn(addRemoteCommand({ name: FLATHUB_NAME, url: FLATHUB_URL }, user), { requiresRoot: !user });
      Utils.log(`Added the Flathub remote to the ${user ? 'user' : 'system'} flatpak installation.`);
    }

    for (const command of installCommands(apps, user)) {
      await $.spawn(command, { requiresRoot: !user });
    }
  }

  private async uninstall(apps: FlatpakApp[], plan: Plan<FlatpakConfig>): Promise<void> {
    if (apps.length === 0) {
      return;
    }

    // flatpak uninstall fails for every app when one of them isn't installed, so only pass the installed ones
    const user = isUser(plan);
    const installed = await installedRefs(user);
    const ids = apps.map((a) => appId(a)).filter((id) => installed.has(id));
    if (ids.length === 0) {
      return;
    }

    await getPty().spawn(uninstallCommand(ids, user), { requiresRoot: !user });
  }
}

export function isUser(plan: Plan<FlatpakConfig>): boolean {
  return Boolean(plan.desiredConfig?.user ?? plan.currentConfig?.user);
}
