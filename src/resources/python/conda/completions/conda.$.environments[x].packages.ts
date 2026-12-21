import { byPopularity, RankedCompletions, sortByRanking } from '../../../../utils/completions.js';

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered HTTP ${response.status}`);
  }

  return await response.json() as T;
}

/** The packages on conda-forge. conda has no download ranking, so they're ordered by the same package's rank on PyPI. */
export default async function loadCondaPackages(): Promise<RankedCompletions> {
  const [channel, pypi] = await Promise.all([
    fetchJson<{ packages: Record<string, unknown> }>('https://conda.anaconda.org/conda-forge/channeldata.json'),
    fetchJson<{ rows: { project: string }[] }>('https://hugovk.dev/top-pypi-packages/top-pypi-packages.min.json'),
  ]);

  // What people create an environment for first. PyTorch is called torch on PyPI.
  const first = ['python', 'numpy', 'pandas', 'pytorch', 'jupyterlab', 'scikit-learn', 'matplotlib', 'scipy'];
  return byPopularity(sortByRanking(Object.keys(channel.packages).sort(), [...first, ...pypi.rows.map((r) => r.project)]));
}
