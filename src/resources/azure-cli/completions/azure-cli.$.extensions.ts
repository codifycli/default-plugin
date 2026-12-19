import { RankedCompletions, byPopularity, sortByRanking } from '../../../utils/completions.js';

// The index az extension add reads (az extension list-available)
const INDEX_URL = 'https://aka.ms/azure-cli-extension-index-v1';

// Extensions people add most, suggested first. The rest follow alphabetically.
const POPULAR = [
  'azure-devops',
  'containerapp',
  'aks-preview',
  'account',
  'ssh',
  'bastion',
  'application-insights',
  'front-door',
  'resource-graph',
  'k8s-extension',
  'connectedk8s',
  'storage-preview',
  'ml',
  'log-analytics',
  'spring',
  'staticwebapp',
  'automation',
  'devcenter',
];

interface ExtensionIndex {
  extensions?: Record<string, unknown>;
}

export default async function loadExtensions(): Promise<RankedCompletions> {
  const response = await fetch(INDEX_URL, { headers: { 'User-Agent': 'codify-completions-cron' } });
  if (!response.ok) {
    throw new Error(`Failed to fetch the Azure CLI extension index: ${response.status} ${response.statusText}`);
  }

  const index = await response.json() as ExtensionIndex;
  const names = Object.keys(index.extensions ?? {}).filter((name) => /^[\da-z][\da-z-]*$/.test(name)).sort();
  return byPopularity(sortByRanking(names, POPULAR));
}
