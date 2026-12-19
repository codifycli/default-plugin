import { byPopularity, RankedCompletions, sortByRanking } from '../../../../utils/completions.js';
import { listOhMyZshFolder } from '../github-contents.js';

// The default theme and the ones most often picked come first, the rest alphabetically
const COMMON_THEMES = ['robbyrussell', 'agnoster', 'af-magic', 'ys', 'bira', 'avit', 'candy', 'gnzh', 'jonathan', 'refined'];

export default async function loadOhMyZshThemes(): Promise<RankedCompletions> {
  const entries = await listOhMyZshFolder('themes');
  const themes = entries
    .filter((e) => e.type === 'file' && e.name.endsWith('.zsh-theme'))
    .map((e) => e.name.replace(/\.zsh-theme$/, ''));
  return byPopularity(sortByRanking(themes, COMMON_THEMES));
}
