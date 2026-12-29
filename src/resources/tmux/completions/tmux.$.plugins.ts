import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { fetchText } from '../../../utils/fetch-list.js';

const COMMON_PLUGINS = [
  'tmux-plugins/tmux-sensible', 'tmux-plugins/tmux-resurrect', 'tmux-plugins/tmux-continuum',
  'tmux-plugins/tmux-yank', 'catppuccin/tmux', 'christoomey/vim-tmux-navigator', 'dracula/tmux',
  'tmux-plugins/tmux-pain-control', 'sainnhe/tmux-fzf', 'fcsonline/tmux-thumbs', 'tmux-plugins/tmux-open',
  'tmux-plugins/tmux-prefix-highlight', 'tmux-plugins/tmux-cpu', 'tmux-plugins/tmux-battery', 'janoamaral/tokyo-night-tmux',
];

/** The plugins of the official list (tmux-plugins/list), the common ones first. */
export default async function loadTmuxPlugins(): Promise<RankedCompletions> {
  const list = await fetchText('https://raw.githubusercontent.com/tmux-plugins/list/master/README.md');
  const names = [...list.matchAll(/^- \[[^\]]+\]\(https:\/\/github\.com\/([\w.-]+\/[\w.-]+?)(?:\.git)?\/?\)/gm)].map((match) => match[1]);
  return byPopularity(sortByRanking([...new Set([...COMMON_PLUGINS, ...names])], COMMON_PLUGINS));
}
