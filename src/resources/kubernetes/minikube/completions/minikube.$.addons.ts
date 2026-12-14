import { byPopularity, RankedCompletions, sortByRanking } from '../../../../utils/completions.js';

// The addons people turn on most, first
const COMMON_ADDONS = [
  'ingress', 'metrics-server', 'dashboard', 'registry', 'ingress-dns', 'storage-provisioner', 'default-storageclass',
  'csi-hostpath-driver', 'volumesnapshots', 'metallb', 'gcp-auth', 'nvidia-device-plugin',
];

/** Every addon is a key of the Addons map in pkg/minikube/assets/addons.go: "ingress": NewAddon(...) */
export default async function loadMinikubeAddons(): Promise<RankedCompletions> {
  const url = 'https://raw.githubusercontent.com/kubernetes/minikube/master/pkg/minikube/assets/addons.go';
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Unable to download ${url}: HTTP ${response.status}`);
  }

  const source = await response.text();
  const addons = [...source.matchAll(/^\s*"([a-z\d][a-z\d-]*)":\s*NewAddon\(/gm)].map((match) => match[1]);
  return byPopularity(sortByRanking([...new Set(addons)].sort(), COMMON_ADDONS));
}
