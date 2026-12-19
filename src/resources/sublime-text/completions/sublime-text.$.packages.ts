import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';

interface Channel {
  packages_cache: Record<string, Array<{ name: string }>>;
}

interface PopularPage {
  packages: Array<{ name: string }>;
}

// 25 packages a page: the 500 most installed are ranked, the rest stay alphabetical after them
const POPULAR_PAGES = 20;

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url}: ${response.status} ${await response.text()}`);
  }

  return await response.json() as T;
}

export default async function loadSublimePackages(): Promise<RankedCompletions> {
  const channel = await fetchJson<Channel>('https://packagecontrol.io/channel_v3.json');
  const names = [...new Set(Object.values(channel.packages_cache).flat().map((p) => p.name))]
    .filter((name) => name !== 'Package Control')
    .sort((a, b) => a.localeCompare(b, 'en', { sensitivity: 'base' }));

  const pages = await Promise.all(
    Array.from({ length: POPULAR_PAGES }, (_, i) =>
      fetchJson<PopularPage>(`https://packagecontrol.io/browse/popular.json?page=${i + 1}`)),
  );
  const ranking = pages.flatMap((page) => page.packages.map((p) => p.name));

  return byPopularity(sortByRanking(names, ranking));
}
