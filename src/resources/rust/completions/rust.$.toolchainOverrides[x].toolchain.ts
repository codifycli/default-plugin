import { byPopularity, RankedCompletions } from '../../../utils/completions.js';
import { fetchText } from '../../../utils/fetch-list.js';

/** The channels, then Rust's stable releases (the headings of its release notes), newest first. */
export default async function loadRustToolchains(): Promise<RankedCompletions> {
  const notes = await fetchText('https://raw.githubusercontent.com/rust-lang/rust/HEAD/RELEASES.md');
  const versions = [...notes.matchAll(/^Version (\d+\.\d+\.\d+) /gm)].map((match) => match[1]);
  return byPopularity(['stable', 'beta', 'nightly', ...versions]);
}
