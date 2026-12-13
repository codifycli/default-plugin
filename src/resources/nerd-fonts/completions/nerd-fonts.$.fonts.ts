import { byPopularity, RankedCompletions, sortByRanking } from '../../../utils/completions.js';
import { githubApiHeaders } from '../../../utils/github-api-headers.js';

// GitHub's download counts favor the archives of every release: the fonts most terminal and prompt guides suggest
// come first, the rest alphabetically
const COMMON_FONTS = [
  'JetBrainsMono', 'FiraCode', 'Meslo', 'Hack', 'CascadiaCode', 'NerdFontsSymbolsOnly', 'SourceCodePro', 'UbuntuMono',
  'Iosevka', 'RobotoMono', 'FiraMono', 'DejaVuSansMono', 'GeistMono', 'Monaspace', 'VictorMono', 'Mononoki',
  'Inconsolata', 'IBMPlexMono', 'CommitMono', 'ZedMono',
];

interface Release {
  assets: Array<{ name: string }>;
}

export default async function loadNerdFonts(): Promise<RankedCompletions> {
  const response = await fetch('https://api.github.com/repos/ryanoasis/nerd-fonts/releases/latest', {
    headers: githubApiHeaders(),
  });

  if (!response.ok) {
    throw new Error(`GitHub API error: ${response.status} ${await response.text()}`);
  }

  const release = await response.json() as Release;
  const fonts = release.assets
    .map((a) => a.name)
    .filter((name) => name.endsWith('.zip'))
    .map((name) => name.slice(0, -'.zip'.length))
    .filter((name) => name !== 'FontPatcher');

  return byPopularity(sortByRanking(fonts, COMMON_FONTS));
}
