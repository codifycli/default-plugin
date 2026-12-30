import { fetchJson } from './fetch-list.js';
import { githubApiHeaders } from './github-api-headers.js';

/** Repositories that match a GitHub search, most stars first, as owner/name. */
export async function searchRepositories(query: string, pages = 3): Promise<string[]> {
  const names: string[] = [];
  for (let page = 1; page <= pages; page++) {
    const { items } = await fetchJson<{ items: Array<{ full_name: string }> }>(
      `https://api.github.com/search/repositories?q=${encodeURIComponent(query)}&sort=stars&per_page=100&page=${page}`,
      githubApiHeaders(),
    );
    names.push(...items.map((item) => item.full_name));
    if (items.length < 100) {
      break;
    }
  }

  return names;
}

interface TreeEntry {
  path: string;
  sha: string;
  type: 'blob' | 'tree';
}

/** The files and folders directly in a folder of a repository (the contents API stops at 1000). */
export async function listRepositoryFolder(repository: string, folder = ''): Promise<TreeEntry[]> {
  let sha = 'HEAD';
  for (const name of ['', ...folder.split('/').filter(Boolean)]) {
    if (name) {
      const entry = (await tree(repository, sha)).find((e) => e.path === name && e.type === 'tree');
      if (!entry) {
        throw new Error(`${repository} has no folder ${folder}`);
      }

      sha = entry.sha;
    }
  }

  return tree(repository, sha);
}

export async function tree(repository: string, sha: string): Promise<TreeEntry[]> {
  const result = await fetchJson<{ tree: TreeEntry[] }>(
    `https://api.github.com/repos/${repository}/git/trees/${sha}`, githubApiHeaders(),
  );
  return result.tree;
}
