import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadDartVersions(): Promise<string[]> {
  return loadMiseVersions('dart');
}
