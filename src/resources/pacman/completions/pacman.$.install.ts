import { byPopularity, sortByRanking } from '../../../utils/completions.js';

/** Every package of the official repositories (core, extra, multilib), most installed first (pkgstats). */
export default async function loadPacmanPackages() {
  const names: string[] = [];
  for (let page = 1, pages = 1; page <= pages; page++) {
    const response = await fetch(`https://archlinux.org/packages/search/json/?repo=Core&repo=Extra&repo=Multilib&page=${page}`);
    if (!response.ok) {
      throw new Error(`archlinux.org returned ${response.status} for page ${page}`);
    }

    const data = await response.json() as { num_pages: number; results: { pkgname: string }[] };
    pages = data.num_pages;
    names.push(...data.results.map((r) => r.pkgname));
  }

  // pkgstats ranks packages by how many Arch installs that report statistics have them
  const stats = await fetch('https://pkgstats.archlinux.de/api/packages?limit=10000&offset=0');
  const ranking = stats.ok
    ? (await stats.json() as { packagePopularities: { name: string }[] }).packagePopularities.map((p) => p.name)
    : [];

  return byPopularity(sortByRanking([...new Set(names)], ranking));
}
