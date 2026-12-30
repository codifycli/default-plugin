import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadCrystalVersions(): Promise<string[]> {
  return loadMiseVersions('crystal');
}
