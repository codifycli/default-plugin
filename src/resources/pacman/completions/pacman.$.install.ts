import { byPopularity, sortByRanking } from '../../../utils/completions.js';
import { fetchJson, mapLimit } from '../../../utils/fetch-list.js';

interface PackagePage {
  num_pages: number;
  results: { pkgname: string }[];
}

function loadPage(page: number): Promise<PackagePage> {
  return fetchJson(`https://archlinux.org/packages/search/json/?repo=Core&repo=Extra&repo=Multilib&page=${page}`);
}

/** Every package of the official repositories (core, extra, multilib), most installed first (pkgstats). */
export default async function loadPacmanPackages() {
  const first = await loadPage(1);
  const pages = Array.from({ length: first.num_pages - 1 }, (_, i) => i + 2);
  // One page after the other took over a minute, a few at a time keeps it short without hammering the site
  const rest = await mapLimit(pages, 4, loadPage);
  const names = [first, ...rest].flatMap(({ results }) => results.map((r) => r.pkgname));

  // pkgstats ranks packages by how many Arch installs that report statistics have them
  const stats = await fetch('https://pkgstats.archlinux.de/api/packages?limit=10000&offset=0');
  const ranking = stats.ok
    ? (await stats.json() as { packagePopularities: { name: string }[] }).packagePopularities.map((p) => p.name)
    : [];

  return byPopularity(sortByRanking([...new Set(names)], ranking));
}
