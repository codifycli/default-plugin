import { RankedCompletions, byPopularity, sortByRanking } from '../../../utils/completions.js';
import { BUILT_IN_COMPONENTS } from '../gcloud-utils.js';

// The manifest the component manager itself reads (gcloud components list)
const MANIFEST_URL = 'https://dl.google.com/dl/cloudsdk/channels/rapid/components-2.json';

// Components people install most, suggested first. The rest follow in the manifest's order.
const POPULAR = [
  'kubectl',
  'gke-gcloud-auth-plugin',
  'beta',
  'alpha',
  'cloud-firestore-emulator',
  'pubsub-emulator',
  'cloud-datastore-emulator',
  'cloud-run-proxy',
  'cloud-sql-proxy',
  'skaffold',
  'minikube',
  'docker-credential-gcr',
  'app-engine-python',
  'app-engine-go',
  'app-engine-java',
  'cbt',
  'bigtable',
  'terraform-tools',
  'log-streaming',
];

interface Manifest {
  components?: Array<{ id?: string; is_hidden?: boolean }>;
}

export default async function loadComponents(): Promise<RankedCompletions> {
  const response = await fetch(MANIFEST_URL, { headers: { 'User-Agent': 'codify-completions-cron' } });
  if (!response.ok) {
    throw new Error(`Failed to fetch the gcloud component manifest: ${response.status} ${response.statusText}`);
  }

  const manifest = await response.json() as Manifest;
  // Hidden components are the per-platform parts of a visible one (kubectl-darwin-arm, ...)
  const ids = [...new Set((manifest.components ?? [])
    .filter((c) => c.id && !c.is_hidden && !BUILT_IN_COMPONENTS.has(c.id))
    .map((c) => c.id!))];

  return byPopularity(sortByRanking(ids, POPULAR));
}
