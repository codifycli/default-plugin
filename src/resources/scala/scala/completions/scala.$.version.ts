import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadScalaVersions(): Promise<string[]> {
  return loadMiseVersions('scala');
}
