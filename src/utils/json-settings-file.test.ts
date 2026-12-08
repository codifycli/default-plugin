import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { JsonSettingsFileParameter, parseJsonc, readJsonSettingsFile } from './json-settings-file.js';

describe('parseJsonc', () => {
  it('parses plain JSON', () => {
    expect(parseJsonc('{"a": 1, "b": [true, null]}')).toEqual({ a: 1, b: [true, null] });
  });

  it('removes line and block comments', () => {
    expect(parseJsonc(`// Zed settings
{
  /* the theme */
  "theme": "One Dark", // trailing comment
  "vim_mode": true
}`)).toEqual({ theme: 'One Dark', vim_mode: true });
  });

  it('removes trailing commas', () => {
    expect(parseJsonc('{"a": [1, 2,], "b": {"c": 1,},}')).toEqual({ a: [1, 2], b: { c: 1 } });
  });

  it('keeps comment markers and commas inside strings', () => {
    expect(parseJsonc('{"url": "https://example.com/*x*/", "s": ",}", "q": "a\\"//b"}'))
      .toEqual({ url: 'https://example.com/*x*/', s: ',}', q: 'a"//b' });
  });
});

describe('JsonSettingsFileParameter', () => {
  let dir: string;
  let file: string;
  let parameter: JsonSettingsFileParameter<any>;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), 'json-settings-'));
    file = path.join(dir, 'nested', 'settings.json');
    parameter = new JsonSettingsFileParameter(() => file, ['mcp']);
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it('returns null when the file does not exist', async () => {
    expect(await parameter.refresh()).toBeNull();
  });

  it('merges declared keys and keeps the others', async () => {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, '// comment\n{ "theme": "dark", "mcp": { "x": {} }, }');

    await parameter.add({ model: 'a' });
    expect(await readJsonSettingsFile(file)).toEqual({ theme: 'dark', mcp: { x: {} }, model: 'a' });
    expect(await parameter.refresh()).toEqual({ theme: 'dark', model: 'a' });
  });

  it('removes keys that are no longer declared on modify', async () => {
    await parameter.add({ a: 1, b: 2 });
    await parameter.modify({ a: 3 }, { a: 1, b: 2 });
    expect(await readJsonSettingsFile(file)).toEqual({ a: 3 });
  });

  it('removes only the declared keys', async () => {
    await parameter.add({ a: 1, b: 2 });
    await parameter.remove({ a: 1 });
    expect(await readJsonSettingsFile(file)).toEqual({ b: 2 });
  });
});
