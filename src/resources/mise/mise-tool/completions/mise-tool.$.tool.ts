import { byPopularity, RankedCompletions } from '../../../../utils/completions.js';
import { loadRankedRegistry } from '../../mise-registry.js';

// Tool names from the mise registry, the common ones first
export default async function loadRanked(): Promise<RankedCompletions> {
  return byPopularity(await loadRankedRegistry());
}
