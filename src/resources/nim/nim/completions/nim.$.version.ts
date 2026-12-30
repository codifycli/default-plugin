import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadNimVersions(): Promise<string[]> {
  return loadMiseVersions('nim');
}
