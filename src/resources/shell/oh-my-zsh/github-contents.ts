import { githubApiHeaders } from '../../../utils/github-api-headers.js';

interface ContentEntry {
  name: string;
  type: 'dir' | 'file' | 'submodule' | 'symlink';
}

/** Entries of a folder of the ohmyzsh repository */
export async function listOhMyZshFolder(folder: string): Promise<ContentEntry[]> {
  const response = await fetch(`https://api.github.com/repos/ohmyzsh/ohmyzsh/contents/${folder}`, {
    headers: githubApiHeaders(),
  });

  if (!response.ok) {
    throw new Error(`GitHub API error: ${response.status} ${await response.text()}`);
  }

  return await response.json() as ContentEntry[];
}
