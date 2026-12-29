import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { fetchJson, fetchText } from '../../../utils/fetch-list.js';

/** Every snap with a page in the store (its sitemap), the ones the store features first. */
export default async function loadSnapPackages(): Promise<RankedCompletions> {
  const [sitemap, featured] = await Promise.all([
    fetchText('https://snapcraft.io/store/sitemap.xml'),
    // Only the order comes from here, so the list doesn't fail with it
    fetchJson<{ results: Array<{ name: string }> }>(
      'https://api.snapcraft.io/v2/snaps/find?q=&fields=title', { 'Snap-Device-Series': '16' },
    ).then(({ results }) => results.map((snap) => snap.name)).catch(() => [] as string[]),
  ]);

  const names = [...sitemap.matchAll(/<loc>https:\/\/snapcraft\.io\/([^</]+)<\/loc>/g)]
    .map((match) => match[1])
    .filter((name) => name !== 'store');
  return byPopularity(sortByRanking([...new Set(names)], featured));
}
