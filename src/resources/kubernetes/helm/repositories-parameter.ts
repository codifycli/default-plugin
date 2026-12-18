import { ArrayStatefulParameter, Plan, SpawnStatus, getPty } from '@codifycli/plugin-core';

import { shellArg } from '../../../utils/shell-escape.js';
import { HelmRepository, parseHelmRepositories, sameRepositoryUrl } from '../kubernetes-utils.js';
import type { HelmConfig } from './helm.js';

/** Reads the repositories Helm knows about (~/.config/helm/repositories.yaml on Linux) */
export async function listHelmRepositories(): Promise<HelmRepository[]> {
  // Helm exits with an error ("no repositories to show") when the list is empty
  const { status, data } = await getPty().spawnSafe('helm repo list -o json', { interactive: true });
  return status === SpawnStatus.SUCCESS ? parseHelmRepositories(data) : [];
}

export class HelmRepositoriesParameter extends ArrayStatefulParameter<HelmConfig, HelmRepository> {
  override getSettings() {
    return {
      type: 'array' as const,
      isElementEqual: (desired: HelmRepository, current: HelmRepository) =>
        desired.name === current.name && sameRepositoryUrl(desired.url, current.url),
    };
  }

  async refresh(): Promise<HelmRepository[] | null> {
    return listHelmRepositories();
  }

  async addItem(repository: HelmRepository, _plan: Plan<HelmConfig>): Promise<void> {
    const $ = getPty();
    // --force-update replaces the URL of a repository that already has this name
    const { status, data } = await $.spawnSafe(
      `helm repo add ${shellArg(repository.name)} ${shellArg(repository.url)} --force-update`,
      { interactive: true },
    );

    if (status !== SpawnStatus.SUCCESS) {
      throw new Error(`Unable to add the Helm repository ${repository.name} (${repository.url}). Check that the URL serves an index.yaml.\n${data.trim()}`);
    }
  }

  async removeItem(repository: HelmRepository, _plan: Plan<HelmConfig>): Promise<void> {
    // When only the URL changed, the new one may already be added under the same name: leave it
    const current = (await listHelmRepositories()).find((r) => r.name === repository.name);
    if (!current || !sameRepositoryUrl(current.url, repository.url)) {
      return;
    }

    await getPty().spawn(`helm repo remove ${shellArg(repository.name)}`, { interactive: true });
  }
}
