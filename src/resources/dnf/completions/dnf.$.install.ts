import { RankedCompletions } from '../../../utils/completions.js';
import { fetchText } from '../../../utils/fetch-list.js';
import { loadRpmPackages } from '../../../utils/rpm-packages.js';

const RELEASES = 'https://dl.fedoraproject.org/pub/fedora/linux/releases';

/** The packages of the newest Fedora release. */
export default async function loadDnfPackages(): Promise<RankedCompletions> {
  const versions = [...(await fetchText(`${RELEASES}/`)).matchAll(/href="(\d+)\/"/g)].map((match) => Number(match[1]));
  return loadRpmPackages([`${RELEASES}/${Math.max(...versions)}/Everything/x86_64/os`]);
}
