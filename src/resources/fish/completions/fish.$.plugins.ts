import { byPopularity, RankedCompletions } from '../../../utils/completions.js';
import { searchRepositories } from '../../../utils/github-search.js';

// Repositories tagged fish-plugin that aren't one: the plugin manager Codify installs itself, and a list
const NOT_PLUGINS = new Set(['jorgebucaran/awsm.fish', 'jorgebucaran/fisher']);

/** The fish plugins on GitHub, most stars first. */
export default async function loadFishPlugins(): Promise<RankedCompletions> {
  const plugins = await searchRepositories('topic:fish-plugin stars:>2');
  return byPopularity(plugins.filter((name) => !NOT_PLUGINS.has(name)));
}
