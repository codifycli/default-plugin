import { getPty, ParameterSetting, Plan, SpawnStatus, StatefulParameter } from '@codifycli/plugin-core';

import type { ConanConfig } from './conan.js';
import { ConanRemote, diffRemotes, parseConanRemotes } from './conan-utils.js';
import { shellArg } from '../../../utils/shell-escape.js';

/** Conan remotes (servers to download packages from), compared by name. Remotes you didn't list are left alone. */
export class ConanRemotesParameter extends StatefulParameter<ConanConfig, ConanRemote[]> {
  getSettings(): ParameterSetting {
    return {
      type: 'array',
      isElementEqual: (desired: ConanRemote, current: ConanRemote) => desired.name === current.name && desired.url === current.url,
      filterInStatelessMode: (desired: ConanRemote[], current: ConanRemote[]) =>
        current.filter((c) => desired.some((d) => d.name === c.name)),
    };
  }

  async refresh(): Promise<ConanRemote[] | null> {
    const $ = getPty();
    const { status, data } = await $.spawnSafe('conan remote list --format=json');
    return status === SpawnStatus.SUCCESS ? parseConanRemotes(data) : [];
  }

  async add(valuesToAdd: ConanRemote[]): Promise<void> {
    await addRemotes(valuesToAdd);
  }

  async modify(newValue: ConanRemote[], previousValue: ConanRemote[], _plan: Plan<ConanConfig>): Promise<void> {
    const { add, remove } = diffRemotes(newValue, previousValue);
    await removeRemotes(remove);
    await addRemotes(add);
  }

  async remove(valuesToRemove: ConanRemote[]): Promise<void> {
    await removeRemotes(valuesToRemove);
  }
}

async function addRemotes(remotes: ConanRemote[]): Promise<void> {
  const $ = getPty();
  for (const remote of remotes) {
    // --force replaces a remote of the same name, which is how a changed url is applied.
    await $.spawn(`conan remote add --force ${shellArg(remote.name)} ${shellArg(remote.url)}`, { interactive: true });
  }
}

async function removeRemotes(remotes: ConanRemote[]): Promise<void> {
  const $ = getPty();
  for (const remote of remotes) {
    await $.spawn(`conan remote remove ${shellArg(remote.name)}`, { interactive: true });
  }
}
