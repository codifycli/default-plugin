import { gunzipSync } from 'node:zlib';

import { byPopularity } from '../../../utils/completions.js';

/**
 * AUR packages that are used (popularity above zero), most popular first. The AUR asks tools to use this daily dump
 * instead of its RPC API for bulk lists.
 */
export default async function loadAurPackages() {
  const response = await fetch('https://aur.archlinux.org/packages-meta-v1.json.gz');
  if (!response.ok) {
    throw new Error(`aur.archlinux.org returned ${response.status}`);
  }

  const raw = Buffer.from(await response.arrayBuffer());
  // fetch may already have decoded the gzip (Content-Encoding) or not (a .gz file served as is)
  const text = raw[0] === 0x1F && raw[1] === 0x8B ? gunzipSync(raw).toString('utf8') : raw.toString('utf8');
  const packages = JSON.parse(text) as { Name: string; Popularity: number }[];

  return byPopularity(packages
    .filter((p) => p.Popularity > 0)
    .sort((a, b) => b.Popularity - a.Popularity)
    .map((p) => p.Name));
}
