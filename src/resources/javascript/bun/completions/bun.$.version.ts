import { githubApiHeaders } from '../../../../utils/github-api-headers.js';
import { versionFromTag } from '../bun-utils.js';

/** Bun's releases, newest first (the tags are bun-v1.2.3) */
export default async function loadBunVersions(): Promise<string[]> {
  const versions: string[] = [];
  for (let page = 1; page <= 3; page++) {
    const response = await fetch(`https://api.github.com/repos/oven-sh/bun/releases?per_page=100&page=${page}`, {
      headers: githubApiHeaders(),
    });

    if (!response.ok) {
      throw new Error(`GitHub API error: ${response.status} ${await response.text()}`);
    }

    const releases = await response.json() as Array<{ draft: boolean; prerelease: boolean; tag_name: string }>;
    for (const release of releases) {
      const version = release.draft || release.prerelease ? null : versionFromTag(release.tag_name);
      if (version) {
        versions.push(version);
      }
    }

    if (releases.length < 100) {
      break;
    }
  }

  return versions;
}
