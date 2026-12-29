import { byPopularity } from '../../../../utils/completions.js';

export default byPopularity([
  'pr checkout', 'pr view --web', 'pr list --author "@me"', 'pr list --search "review-requested:@me"',
  'pr create --fill', 'pr merge --squash --delete-branch', 'pr checks --watch', 'run watch', 'run list', 'issue list',
  'issue view --web', 'repo view --web',
]);
