import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { listRepositoryFolder } from '../../../utils/github-search.js';

const COMMON_THEMES = [
  'Catppuccin Mocha', 'Dracula', 'TokyoNight', 'Gruvbox Dark', 'Nord', 'Atom One Dark', 'Rose Pine',
  'Kanagawa Wave', 'Everforest Dark Hard', 'GitHub Dark', 'Catppuccin Latte', 'Atom One Light',
];

/** Ghostty bundles the themes of iTerm2-Color-Schemes, one file each. */
export default async function loadGhosttyThemes(): Promise<RankedCompletions> {
  const files = await listRepositoryFolder('mbadolato/iTerm2-Color-Schemes', 'ghostty');
  return byPopularity(sortByRanking(files.map((file) => file.path).sort(), COMMON_THEMES));
}
