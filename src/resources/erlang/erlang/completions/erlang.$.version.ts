import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadErlangVersions(): Promise<string[]> {
  return loadMiseVersions('erlang');
}
