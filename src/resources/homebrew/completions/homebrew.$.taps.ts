import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { searchRepositories } from '../../../utils/github-search.js';

const COMMON_TAPS = [
  'hashicorp/tap', 'mongodb/brew', 'supabase/tap', 'stripe/stripe-cli', 'oven-sh/bun', 'codifycli/tap', 'aws/tap',
  'azure/functions', 'heroku/brew', 'planetscale/tap', 'dart-lang/dart', 'leoafarias/fvm', 'shivammathur/php',
  'd12frosted/emacs-plus', 'homebrew-ffmpeg/ffmpeg', 'buo/cask-upgrade', 'nikitabobko/tap', 'koekeishiya/formulae',
  'FelixKratz/formulae', 'goreleaser/tap', 'charmbracelet/tap', 'ngrok/ngrok', 'teamookla/speedtest', 'jesseduffield/lazygit',
  'derailed/k9s', 'fluxcd/tap', 'argoproj/tap', 'pulumi/tap', 'confluentinc/tap', 'cirruslabs/cli', 'xcodesorg/made',
];

/** Common taps, then the ones on GitHub with the most stars. The repository owner/homebrew-name is the tap owner/name. */
export default async function loadHomebrewTaps(): Promise<RankedCompletions> {
  const repositories = await searchRepositories('homebrew- in:name stars:>15 archived:false');
  const taps = repositories
    .filter((name) => /^[^/]+\/homebrew-./.test(name) && !name.startsWith('Homebrew/'))
    .map((name) => name.replace('/homebrew-', '/'));
  return byPopularity(sortByRanking([...new Set([...COMMON_TAPS, ...taps])], COMMON_TAPS));
}
