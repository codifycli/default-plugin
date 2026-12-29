import { byPopularity, RankedCompletions } from '../../../../utils/completions.js';
import { fetchJson } from '../../../../utils/fetch-list.js';

const COMMON_PLUGINS = [
  'poetry-plugin-export', 'poetry-plugin-shell', 'poetry-dynamic-versioning', 'poetry-plugin-up', 'poetry-plugin-bundle',
  'poetry-plugin-dotenv', 'poetry-multiproject-plugin', 'poetry-plugin-sort', 'poetry-plugin-mono-repo-deps',
  'poethepoet',
];

/** Common plugins, then the ones among PyPI's 15,000 most downloaded packages. */
export default async function loadPoetryPlugins(): Promise<RankedCompletions> {
  const { rows } = await fetchJson<{ rows: Array<{ project: string }> }>('https://hugovk.dev/top-pypi-packages/top-pypi-packages.min.json');
  const plugins = rows.map((row) => row.project).filter((name) => /^poetry-.*plugin|^poetry-plugin-/.test(name));
  return byPopularity([...COMMON_PLUGINS, ...plugins]);
}
