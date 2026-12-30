import { listRepositoryFolder } from '../../utils/github-search.js';

/** The skills that come with OpenClaw, one folder each. */
export async function loadOpenclawSkills(): Promise<string[]> {
  return (await listRepositoryFolder('openclaw/openclaw', 'skills'))
    .filter(({ type }) => type === 'tree')
    .map(({ path }) => path);
}
