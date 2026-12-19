import { byPopularity, RankedCompletions, sortByRanking } from '../../../../utils/completions.js';
import { listOhMyZshFolder } from '../github-contents.js';

// GitHub has no usage numbers for plugins: the ones most setup guides turn on come first, the rest alphabetically
const COMMON_PLUGINS = [
  'git', 'z', 'docker', 'sudo', 'kubectl', 'fzf', 'history', 'npm', 'node', 'python', 'brew', 'macos',
  'docker-compose', 'colored-man-pages', 'extract', 'aws', 'gh', 'terraform', 'tmux', 'web-search', 'copypath',
  'dirhistory', 'command-not-found', 'vscode', 'yarn', 'golang', 'rust', 'nvm', 'pyenv', 'ssh-agent',
];

export default async function loadOhMyZshPlugins(): Promise<RankedCompletions> {
  const entries = await listOhMyZshFolder('plugins');
  const plugins = entries.filter((e) => e.type === 'dir').map((e) => e.name);
  return byPopularity(sortByRanking(plugins, COMMON_PLUGINS));
}
