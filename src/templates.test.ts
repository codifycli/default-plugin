import { describe, expect, it } from 'vitest';

import { checkTemplate, listTemplateNames, parseJsonc, readTemplate } from '../scripts/templates.js';

// The official templates in templates/ (published by scripts/sync-templates.ts)
describe('templates', () => {
  const names = listTemplateNames();
  const allNames = new Set(names);

  it('has templates', () => {
    expect(names.length).toBeGreaterThan(0);
  });

  it.each(names)('%s can be published', (name) => {
    expect(checkTemplate(readTemplate(name), allNames)).toEqual([]);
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
