import { parse } from 'smol-toml';

const REGISTRY_URL = 'https://raw.githubusercontent.com/zed-industries/extensions/main/extensions.toml';

/** Every extension in Zed's registry, which is a table per extension id */
export default async function loadZedExtensions(): Promise<string[]> {
  const response = await fetch(REGISTRY_URL);
  if (!response.ok) {
    throw new Error(`${REGISTRY_URL} answered HTTP ${response.status}`);
  }

  return Object.keys(parse(await response.text())).sort();
}
