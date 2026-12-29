import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadFlutterVersions(): Promise<string[]> {
  return loadMiseVersions('flutter');
}
