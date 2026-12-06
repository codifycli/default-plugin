import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';

// Formulae ranked by how often they were installed on request (not as a dependency) in the last year
export default async function loadHomebrewFormulae(): Promise<RankedCompletions> {
  const [formulae, analytics] = await Promise.all([
    fetch('https://formulae.brew.sh/api/formula.json').then((r) => r.json() as Promise<Array<{ name: string }>>),
    fetch('https://formulae.brew.sh/api/analytics/install-on-request/365d.json')
      .then((r) => r.json() as Promise<{ items: Array<{ formula: string }> }>)
      .catch(() => ({ items: [] })),
  ]);

  const names = formulae.map((f) => f.name).sort();
  return byPopularity(sortByRanking(names, analytics.items.map((i) => i.formula)));
}
