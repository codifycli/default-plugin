import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { githubApiHeaders } from '../../../utils/github-api-headers.js';

// The presets that look good out of the box first, then the rest alphabetically
const COMMON_PRESETS = [
  'tokyo-night', 'pastel-powerline', 'gruvbox-rainbow', 'catppuccin-powerline', 'nerd-font-symbols', 'pure-preset',
  'plain-text-symbols', 'no-nerd-font', 'bracketed-segments', 'jetpack',
];

interface ContentEntry {
  name: string;
  type: string;
}

/** Starship's presets are the .toml files in docs/public/presets/toml of its repository */
export default async function loadStarshipPresets(): Promise<RankedCompletions> {
  const response = await fetch('https://api.github.com/repos/starship/starship/contents/docs/public/presets/toml', {
    headers: githubApiHeaders(),
  });

  if (!response.ok) {
    throw new Error(`GitHub API error: ${response.status} ${await response.text()}`);
  }

  const entries = await response.json() as ContentEntry[];
  const presets = entries
    .filter((e) => e.type === 'file' && e.name.endsWith('.toml'))
    .map((e) => e.name.slice(0, -'.toml'.length));

  return byPopularity(sortByRanking(presets, COMMON_PRESETS));
}
