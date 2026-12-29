import { byPopularity, RankedCompletions } from '../../../../utils/completions.js';
import { fetchJson } from '../../../../utils/fetch-list.js';

/** minikube's own keywords, then every patch release of the supported Kubernetes versions, newest first. */
export default async function loadKubernetesVersions(): Promise<RankedCompletions> {
  const today = new Date().toISOString().slice(0, 10);
  const cycles = await fetchJson<Array<{ eol: string; latest: string }>>('https://endoflife.date/api/kubernetes.json');
  const versions = cycles.filter(({ eol }) => eol > today).flatMap(({ latest }) => {
    const [major, minor, patch] = latest.split('.').map(Number);
    return Array.from({ length: patch + 1 }, (_, i) => `v${major}.${minor}.${patch - i}`);
  });
  return byPopularity(['stable', 'latest', ...versions]);
}
