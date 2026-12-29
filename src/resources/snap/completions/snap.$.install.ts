import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { fetchJson } from '../../../utils/fetch-list.js';

const HEADERS = { 'Snap-Device-Series': '16' };

/** Every snap in the store (the list snapd completes `snap install` with), the ones the store features first. */
export default async function loadSnapPackages(): Promise<RankedCompletions> {
  const [names, featured] = await Promise.all([
    fetchJson<{ _embedded: { 'clickindex:package': Array<{ package_name: string }> } }>(
      'https://api.snapcraft.io/api/v1/snaps/names', { ...HEADERS, Accept: 'application/hal+json' },
    ),
    fetchJson<{ results: Array<{ name: string }> }>('https://api.snapcraft.io/v2/snaps/find?q=&fields=title', HEADERS)
      .then(({ results }) => results.map((snap) => snap.name))
      .catch(() => [] as string[]),
  ]);

  return byPopularity(sortByRanking(names._embedded['clickindex:package'].map((snap) => snap.package_name), featured));
}
