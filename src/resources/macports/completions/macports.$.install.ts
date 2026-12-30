import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { mapLimit } from '../../../utils/fetch-list.js';
import { listRepositoryFolder, tree } from '../../../utils/github-search.js';

const COMMON_PORTS = [
  'git', 'wget', 'curl', 'python313', 'python312', 'nodejs22', 'nodejs24', 'go', 'rust', 'cmake', 'ffmpeg', 'ImageMagick',
  'vim', 'neovim', 'tmux', 'htop', 'jq', 'ripgrep', 'fzf', 'bat', 'gnupg2', 'openssl', 'postgresql17', 'mariadb-11.4',
  'redis', 'nginx', 'php84', 'ruby34', 'gcc14', 'clang-19', 'coreutils', 'tree', 'zsh', 'fish', 'wireshark4',
];

/** MacPorts keeps one folder per port in one folder per category. */
export default async function loadMacports(): Promise<RankedCompletions> {
  const categories = (await listRepositoryFolder('macports/macports-ports'))
    .filter(({ path, type }) => type === 'tree' && !/^[._]/.test(path));
  const ports = await mapLimit(categories, 4, async ({ sha }) => (await tree('macports/macports-ports', sha))
    .filter(({ type }) => type === 'tree')
    .map(({ path }) => path));

  // Python and Perl modules are dependencies of other ports: people use pip and cpan for them
  const names = ports.flat().filter((name) => !/^(py|p5)-/.test(name)).sort();
  return byPopularity(sortByRanking([...new Set([...COMMON_PORTS, ...names])], COMMON_PORTS));
}
