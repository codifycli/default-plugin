import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';

// Casks ranked by installs in the last year
export default async function loadHomebrewCasks(): Promise<RankedCompletions> {
  const [casks, analytics] = await Promise.all([
    fetch('https://formulae.brew.sh/api/cask.json').then((r) => r.json() as Promise<Array<{ full_token: string }>>),
    fetch('https://formulae.brew.sh/api/analytics/cask-install/365d.json')
      .then((r) => r.json() as Promise<{ items: Array<{ cask: string }> }>)
      .catch(() => ({ items: [] })),
  ]);

  const names = [...new Set(casks.map((c) => c.full_token))].sort();
  return byPopularity(sortByRanking(names, analytics.items.map((i) => i.cask)));
}
