import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadElixirVersions(): Promise<string[]> {
  return loadMiseVersions('elixir');
}
