import { ParameterSetting, Plan, StatefulParameter, getPty } from '@codifycli/plugin-core';

import type { FlatpakConfig } from './flatpak.js';
import { FlatpakRemote, addRemoteCommand, deleteRemoteCommand } from './flatpak-utils.js';
import { isUser, remoteNames } from './install-parameter.js';

export class FlatpakRemotesParameter extends StatefulParameter<FlatpakConfig, FlatpakRemote[]> {

  getSettings(): ParameterSetting {
    return {
      type: 'array',
      // flatpak lists a remote by the repository it points to, not the .flatpakrepo file it was added from, so
      // remotes are matched by name
      isElementEqual: (a: FlatpakRemote, b: FlatpakRemote) => a.name === b.name,
      filterInStatelessMode: (desired: FlatpakRemote[], current: FlatpakRemote[]) =>
        current.filter((c) => desired.some((d) => d.name === c.name)),
    }
  }

  async refresh(desired: FlatpakRemote[] | null, config: Partial<FlatpakConfig>): Promise<FlatpakRemote[] | null> {
    const names = await remoteNames(config.user);
    const result = (desired ?? []).filter((d) => names.has(d.name));
    return result.length > 0 ? result : null;
  }

  async add(valueToAdd: FlatpakRemote[], plan: Plan<FlatpakConfig>): Promise<void> {
    await this.addRemotes(valueToAdd, plan);
  }

  async modify(newValue: FlatpakRemote[], previousValue: FlatpakRemote[], plan: Plan<FlatpakConfig>): Promise<void> {
    await this.deleteRemotes(previousValue.filter((p) => !newValue.some((n) => n.name === p.name)), plan);
    await this.addRemotes(newValue.filter((n) => !previousValue.some((p) => p.name === n.name)), plan);
  }

  async remove(valueToRemove: FlatpakRemote[], plan: Plan<FlatpakConfig>): Promise<void> {
    await this.deleteRemotes(valueToRemove, plan);
  }

  private async addRemotes(remotes: FlatpakRemote[], plan: Plan<FlatpakConfig>): Promise<void> {
    const user = isUser(plan);
    for (const remote of remotes) {
      await getPty().spawn(addRemoteCommand(remote, user), { requiresRoot: !user });
    }
  }

  private async deleteRemotes(remotes: FlatpakRemote[], plan: Plan<FlatpakConfig>): Promise<void> {
    const user = isUser(plan);
    const existing = await remoteNames(user);
    for (const remote of remotes.filter((r) => existing.has(r.name))) {
      // Without --force flatpak refuses to delete a remote that installed apps still come from, which is what we want
      await getPty().spawn(deleteRemoteCommand(remote.name, user), { requiresRoot: !user });
    }
  }
}
