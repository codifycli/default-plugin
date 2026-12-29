import { fetchJson } from '../../../../utils/fetch-list.js';

/** Yarn's modern releases, then the last releases of Yarn 1. They are published as two npm packages. */
export default async function loadYarnVersions(): Promise<string[]> {
  const lists = await Promise.all(['@yarnpkg/cli-dist', 'yarn'].map((name) => fetchJson<{ versions: Record<string, unknown> }>(
    `https://registry.npmjs.org/${name}`, { Accept: 'application/vnd.npm.install-v1+json' },
  )));
  const [modern, classic] = lists.map(({ versions }) => Object.keys(versions).filter((v) => /^\d+\.\d+\.\d+$/.test(v)));
  return [...modern, ...classic.filter((version) => version.startsWith('1.22.'))];
}
