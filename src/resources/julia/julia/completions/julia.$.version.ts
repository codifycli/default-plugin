import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadJuliaVersions(): Promise<string[]> {
  return loadMiseVersions('julia');
}
