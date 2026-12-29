import { byPopularity, RankedCompletions, sortByRanking } from '../../utils/completions.js';
import { fetchJson } from '../../utils/fetch-list.js';

const COMMON_FAMILIES = [
  'JetBrainsMono Nerd Font', 'FiraCode Nerd Font', 'MesloLGS Nerd Font', 'Hack Nerd Font', 'CaskaydiaCove Nerd Font',
  'JetBrains Mono', 'Fira Code', 'Menlo', 'SF Mono', 'Cascadia Code', 'Source Code Pro', 'Iosevka', 'Monaco',
  'Ubuntu Mono', 'DejaVu Sans Mono', 'IBM Plex Mono', 'Geist Mono', 'Berkeley Mono',
];

/** Font families for a terminal: the common ones, then the family of every Nerd Font (the nerd-fonts resource). */
export async function loadTerminalFonts(): Promise<RankedCompletions> {
  const { fonts } = await fetchJson<{ fonts: Array<{ patchedName: string }> }>(
    'https://raw.githubusercontent.com/ryanoasis/nerd-fonts/master/bin/scripts/lib/fonts.json',
  );
  const families = fonts.map((font) => `${font.patchedName} Nerd Font`).sort();
  return byPopularity(sortByRanking([...new Set([...COMMON_FAMILIES, ...families])], COMMON_FAMILIES));
}
