import { fetchJson } from '../../../utils/fetch-list.js';

interface HelmRepository {
  name: string;
  url: string;
}

const PAGE_SIZE = 60; // the largest Artifact Hub answers
const PAGES = 5;

/** The repositories of the charts with the most stars on Artifact Hub, most stars first. */
export async function loadHelmRepositories(): Promise<HelmRepository[]> {
  const repositories = new Map<string, HelmRepository>();
  for (let page = 0; page < PAGES; page++) {
    const { packages } = await fetchJson<{ packages: Array<{ repository: HelmRepository }> }>(
      `https://artifacthub.io/api/v1/packages/search?kind=0&sort=stars&limit=${PAGE_SIZE}&offset=${page * PAGE_SIZE}`,
    );
    for (const { repository } of packages) {
      // Charts in OCI registries are installed by address, without adding a repository
      if (repository.url.startsWith('http') && !repositories.has(repository.url)) {
        repositories.set(repository.url, repository);
      }
    }
  }

  return [...repositories.values()];
}
