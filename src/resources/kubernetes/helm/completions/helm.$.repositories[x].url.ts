import { byPopularity, RankedCompletions } from '../../../../utils/completions.js';
import { loadHelmRepositories } from '../helm-repositories.js';

export default async function loadHelmRepositoryUrls(): Promise<RankedCompletions> {
  return byPopularity((await loadHelmRepositories()).map((repository) => repository.url));
}
