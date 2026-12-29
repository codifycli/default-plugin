import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadPerlVersions(): Promise<string[]> {
  return loadMiseVersions('perl');
}
