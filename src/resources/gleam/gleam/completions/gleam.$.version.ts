import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadGleamVersions(): Promise<string[]> {
  return loadMiseVersions('gleam');
}
