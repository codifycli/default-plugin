import { loadMiseVersions } from '../../../../utils/mise-versions.js';

export default async function loadClojureVersions(): Promise<string[]> {
  return loadMiseVersions('clojure');
}
