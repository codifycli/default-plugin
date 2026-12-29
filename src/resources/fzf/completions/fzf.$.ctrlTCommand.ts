import { byPopularity } from '../../../utils/completions.js';

export default byPopularity([
  'fd --type f --hidden --exclude .git', 'fd --hidden --exclude .git', 'rg --files --hidden --glob "!.git"',
]);
