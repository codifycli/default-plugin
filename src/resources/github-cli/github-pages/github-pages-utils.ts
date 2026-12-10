/** "owner/name", or a bare name for a repository of the signed-in user. */
export const GITHUB_REPOSITORY_REGEX = /^(?:[\w.-]+\/)?[\w.-]+$/;

/**
 * The full owner/name of the repository to publish from. Without one, the user site repository
 * (<login>.github.io), which GitHub serves at the root of https://<login>.github.io.
 */
export function resolveRepository(login: string, repository?: string): string {
  if (!repository) {
    return `${login}/${login}.github.io`;
  }

  return repository.includes('/') ? repository : `${login}/${repository}`;
}

/** The address GitHub serves the site at, before any custom domain. */
export function pagesUrl(repository: string): string {
  const [owner, name] = repository.split('/');
  const userSite = `${owner.toLowerCase()}.github.io`;
  return name.toLowerCase() === userSite ? `https://${userSite}/` : `https://${userSite}/${name}/`;
}

/** The commit email GitHub links to the account without showing the real address. */
export function noreplyEmail(id: string, login: string): string {
  return `${id}+${login}@users.noreply.github.com`;
}

/** `gh api user --jq '.id,.login'` prints the id and the login on two lines. */
export function parseUser(output: string): { id: string; login: string } | null {
  const [id, login] = output.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  return id && login && /^\d+$/.test(id) ? { id, login } : null;
}
