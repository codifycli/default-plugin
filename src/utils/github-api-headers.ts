/**
 * Headers for GitHub REST API calls made by completion scripts.
 *
 * Unauthenticated requests are limited to 60 per hour per IP, which shared GitHub Actions
 * runners exhaust easily. The completions workflow exposes the job's token as GITHUB_TOKEN.
 */
export function githubApiHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'User-Agent': 'codify-completions',
    Accept: 'application/vnd.github+json',
  };

  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  return headers;
}
