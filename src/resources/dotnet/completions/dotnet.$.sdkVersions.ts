import { RELEASES_INDEX_URL, ReleaseChannel, sdkVersionsFromIndex } from '../dotnet-utils.js';

/** The newest SDK of every .NET channel (10.0.101, 9.0.308, 8.0.416...), newest first */
export default async function loadDotnetSdkVersions(): Promise<string[]> {
  const response = await fetch(RELEASES_INDEX_URL);
  if (!response.ok) {
    throw new Error(`Unable to load the .NET releases index: ${response.status} ${await response.text()}`);
  }

  const index = await response.json() as { 'releases-index': ReleaseChannel[] };
  const sdks = sdkVersionsFromIndex(index['releases-index'] ?? []);
  const channels = sdks.map((v) => v.split('.').slice(0, 2).join('.'));
  return [...sdks, ...channels];
}
