import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { fetchJson } from '../../../utils/fetch-list.js';

const COMMON_THEMES = [
  'Catppuccin-Mocha', 'Dracula', 'Tokyo Night', 'Gruvbox Dark', 'Nord', 'One Dark', 'Solarized Dark',
  'Kanagawa', 'Everforest Dark Medium', 'Catppuccin-Latte', 'Solarized Light', 'Gruvbox Light',
];

/** The themes `kitten themes` lists. */
export default async function loadKittyThemes(): Promise<RankedCompletions> {
  const themes = await fetchJson<Array<{ name: string }>>('https://raw.githubusercontent.com/kovidgoyal/kitty-themes/master/themes.json');
  return byPopularity(sortByRanking(themes.map((theme) => theme.name), COMMON_THEMES));
}
