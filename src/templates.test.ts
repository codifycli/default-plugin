import { describe, expect, it } from 'vitest';

import { checkTemplate, listTemplates, parseJsonc, readTemplate, sourceOf, templateRefOf } from '../scripts/templates.js';

// The official templates in templates/ (published by scripts/sync-templates.ts)
describe('templates', () => {
  const all = listTemplates();

  it('has templates', () => {
    expect(all.length).toBeGreaterThan(0);
  });

  it.each(all.map((ref) => [sourceOf(ref), ref] as const))('%s can be published', (_, ref) => {
    expect(checkTemplate(readTemplate(ref), all)).toEqual([]);
  });
});

describe('parseJsonc', () => {
  it('keeps comment markers and commas inside strings', () => {
    expect(parseJsonc(`[
      // a comment
      { "type": "action", "action": "echo 'a // b, ]' /* c */", }, /* block */
    ]`)).toEqual([{ type: 'action', action: "echo 'a // b, ]' /* c */" }]);
  });

  it('keeps escaped quotes', () => {
    expect(parseJsonc('["a \\" // b"]')).toEqual(['a " // b']);
  });
});

describe('templateRefOf', () => {
  it.each([
    ['nodejs', { profile: 'codify', name: 'nodejs' }],
    ['@codify/nodejs', { profile: 'codify', name: 'nodejs' }],
    ['@codify/nodejs@1.2.0', { profile: 'codify', name: 'nodejs' }],
    ['@github-projects/openclaw', { profile: 'github-projects', name: 'openclaw' }],
    ['github-projects/openclaw', { profile: 'github-projects', name: 'openclaw' }],
    ['templates/github-projects/openclaw/codify.jsonc', { profile: 'github-projects', name: 'openclaw' }],
  ])('%s', (arg, ref) => {
    expect(templateRefOf(arg)).toEqual(ref);
  });
});
