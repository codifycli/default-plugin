import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadKotlinVersions(): Promise<string[]> {
  return loadMiseVersions('kotlin');
}
