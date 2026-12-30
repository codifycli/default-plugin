import { byPopularity } from '../../../utils/completions.js';

export default byPopularity([
  'fd --type f --hidden --exclude .git', 'fd --type f --hidden --follow --exclude .git',
  'rg --files --hidden --glob "!.git"', 'git ls-files',
]);
