import { RankedCompletions, byPopularity } from '../../../../utils/completions.js';

interface RepositoryPage {
  results: Array<{ name: string }>;
}

/**
 * The 100 most pulled official images (nginx, postgres, redis...), most pulled first. Docker Hub doesn't page past
 * the first 100 without a login.
 */
export default async function loadOfficialImages(): Promise<RankedCompletions> {
  const response = await fetch('https://hub.docker.com/v2/repositories/library/?page_size=100&ordering=pull_count');
  if (!response.ok) {
    throw new Error(`Docker Hub returned ${response.status}`);
  }

  const page = await response.json() as RepositoryPage;
  return byPopularity(page.results.map((r) => r.name));
}
