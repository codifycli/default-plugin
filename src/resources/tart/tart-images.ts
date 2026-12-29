import { byPopularity, RankedCompletions } from '../../utils/completions.js';
import { fetchJson } from '../../utils/fetch-list.js';

// Cirrus Labs publishes the images Tart's documentation uses: vanilla (only macOS), base (Homebrew and common tools)
// and xcode (base with Xcode, a tag per version)
const MACOS_RELEASES = ['golden-gate', 'tahoe', 'sequoia', 'sonoma'];
const REPOSITORIES = [
  ...['base', 'vanilla', 'xcode'].flatMap((kind) => MACOS_RELEASES.map((release) => `cirruslabs/macos-${release}-${kind}`)),
  'cirruslabs/ubuntu', 'cirruslabs/debian', 'cirruslabs/fedora',
];

export async function loadTartImages(): Promise<RankedCompletions> {
  const lists = await Promise.all(REPOSITORIES.map(async (repository) => {
    const { token } = await fetchJson<{ token: string }>(`https://ghcr.io/token?scope=repository:${repository}:pull`);
    const { tags } = await fetchJson<{ tags: string[] }>(
      `https://ghcr.io/v2/${repository}/tags/list?n=1000`, { Authorization: `Bearer ${token}` },
    );
    return tags
      .filter((tag) => tag === 'latest' || /^[a-z]+$|^\d+(\.\d+)*$/.test(tag))
      .sort((a, b) => Number(b === 'latest') - Number(a === 'latest') || b.localeCompare(a, 'en', { numeric: true }))
      .map((tag) => `ghcr.io/${repository}:${tag}`);
  }));

  // The newest build of every image first, then the pinned versions
  const images = lists.flat();
  return byPopularity([...images.filter((i) => i.endsWith(':latest')), ...images.filter((i) => !i.endsWith(':latest'))]);
}
