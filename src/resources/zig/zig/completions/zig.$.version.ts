import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadZigVersions(): Promise<string[]> {
  return loadMiseVersions('zig');
}
