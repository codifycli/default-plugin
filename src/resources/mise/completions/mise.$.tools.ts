import { byPopularity, RankedCompletions } from '../../../utils/completions.js';
import { loadRankedRegistry } from '../mise-registry.js';

// Values are full tool@version specs so picking one gives a valid entry: node@lts first, then <tool>@latest
export default async function loadRanked(): Promise<RankedCompletions> {
  const names = await loadRankedRegistry();
  return byPopularity(['node@lts', ...names.map((name) => `${name}@latest`)]);
}
