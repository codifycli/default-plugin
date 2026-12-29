import { fetchJson } from '../../../../utils/fetch-list.js';

/** pnpm's releases. The abbreviated document has only the versions, a tenth of the size. */
export default async function loadPnpmVersions(): Promise<string[]> {
  const { versions } = await fetchJson<{ versions: Record<string, unknown> }>(
    'https://registry.npmjs.org/pnpm', { Accept: 'application/vnd.npm.install-v1+json' },
  );
  return Object.keys(versions).filter((version) => /^\d+\.\d+\.\d+$/.test(version));
}
