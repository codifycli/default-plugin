import { describe, expect, it } from 'vitest';

import { GITHUB_REPOSITORY_REGEX, noreplyEmail, pagesUrl, parseUser, resolveRepository } from './github-pages-utils.js';

describe('github pages utils', () => {
  it('defaults to the user site repository', () => {
    expect(resolveRepository('octocat')).toBe('octocat/octocat.github.io');
    expect(resolveRepository('octocat', 'blog')).toBe('octocat/blog');
    expect(resolveRepository('octocat', 'acme/site')).toBe('acme/site');
  });

  it('validates repository names', () => {
    expect(GITHUB_REPOSITORY_REGEX.test('blog')).toBe(true);
    expect(GITHUB_REPOSITORY_REGEX.test('acme/my.site')).toBe(true);
    expect(GITHUB_REPOSITORY_REGEX.test('https://github.com/acme/site')).toBe(false);
    expect(GITHUB_REPOSITORY_REGEX.test('a/b/c')).toBe(false);
  });

  it('works out the site address', () => {
    expect(pagesUrl('octocat/octocat.github.io')).toBe('https://octocat.github.io/');
    expect(pagesUrl('Octocat/octocat.github.io')).toBe('https://octocat.github.io/');
    expect(pagesUrl('octocat/blog')).toBe('https://octocat.github.io/blog/');
  });

  it('parses the user and builds the noreply email', () => {
    expect(parseUser('583231\noctocat\n')).toEqual({ id: '583231', login: 'octocat' });
    expect(parseUser('not logged in')).toBeNull();
    expect(noreplyEmail('583231', 'octocat')).toBe('583231+octocat@users.noreply.github.com');
  });
});
