import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadLuaVersions(): Promise<string[]> {
  return loadMiseVersions('lua');
}
