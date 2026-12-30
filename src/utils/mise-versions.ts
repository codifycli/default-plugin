import { fetchText } from './fetch-list.js';

/** The stable releases of a tool that mise can install, newest first. `tool` is mise's name for it (haskell is ghc). */
export async function loadMiseVersions(tool: string): Promise<string[]> {
  return stableReleases(await fetchText(`https://mise-versions.jdx.dev/${tool}`));
}

/** Keeps plain release numbers: the lists also have nightlies, release candidates and builds (1.17.3-otp-27). */
export function stableReleases(list: string): string[] {
  return list.split('\n').map((line) => line.trim()).filter((line) => /^\d+(\.\d+)*$/.test(line)).reverse();
}
