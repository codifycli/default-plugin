import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadGroovyVersions(): Promise<string[]> {
  return loadMiseVersions('groovy');
}
