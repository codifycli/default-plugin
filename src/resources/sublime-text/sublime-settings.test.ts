import { describe, expect, it } from 'vitest';

import { parseSublimeJson, stringifySublimeJson } from './sublime-settings.js';

describe('parseSublimeJson', () => {
  it('reads settings with comments and trailing commas', () => {
    const content = `// Settings in here override those in "Default/Preferences.sublime-settings",
// and are overridden in turn by syntax-specific settings.
{
\t"font_size": 14, // bigger
\t/* block
\t   comment */
\t"ignored_packages": [
\t\t"Vintage",
\t],
\t"theme": "auto",
}
`;
    expect(parseSublimeJson(content)).toEqual({
      font_size: 14,
      ignored_packages: ['Vintage'],
      theme: 'auto',
    });
  });

  it('keeps comment markers and commas inside strings', () => {
    const content = '{ "url": "https://example.com/a,}", "glob": "/* not a comment */", "quote": "say \\"hi\\" // ok" }';
    expect(parseSublimeJson(content)).toEqual({
      glob: '/* not a comment */',
      quote: 'say "hi" // ok',
      url: 'https://example.com/a,}',
    });
  });

  it('reads an empty file as no settings', () => {
    expect(parseSublimeJson('')).toEqual({});
    expect(parseSublimeJson('  \n')).toEqual({});
  });

  it('rejects files that aren\'t an object', () => {
    expect(() => parseSublimeJson('[]')).toThrow();
    expect(() => parseSublimeJson('{ "a": }')).toThrow();
  });

  it('reads Package Control settings', () => {
    const content = '{\n\t"bootstrapped": true,\n\t"installed_packages":\n\t[\n\t\t"A File Icon",\n\t\t"Package Control",\n\t],\n}';
    expect(parseSublimeJson(content).installed_packages).toEqual(['A File Icon', 'Package Control']);
  });
});

describe('stringifySublimeJson', () => {
  it('writes tabs like Sublime Text, and reads back', () => {
    const settings = { font_size: 14, ignored_packages: ['Vintage'] };
    const content = stringifySublimeJson(settings);
    expect(content).toBe('{\n\t"font_size": 14,\n\t"ignored_packages": [\n\t\t"Vintage"\n\t]\n}\n');
    expect(parseSublimeJson(content)).toEqual(settings);
  });
});
