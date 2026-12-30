import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadHaskellVersions(): Promise<string[]> {
  return loadMiseVersions('ghc');
}
