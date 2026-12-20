import { describe, expect, it } from 'vitest';

import { SCHEMA_URL, configPaths, findConfigPath, parseConfig, readDeclared, stripJsonc, updateConfig } from './opencode-config.js';

describe('opencode config', () => {
  it('reads JSONC: comments and trailing commas, but not inside strings', () => {
    const text = `{
  // the model
  "model": "ollama/qwen3:8b", /* inline */
  "instructions": ["CONTRIBUTING.md",],
  "url": "http://localhost:11434/v1",
}`;
    expect(parseConfig(text)).toEqual({
      model: 'ollama/qwen3:8b',
      instructions: ['CONTRIBUTING.md'],
      url: 'http://localhost:11434/v1',
    });
    expect(stripJsonc('{"a": "x // y"}')).toBe('{"a": "x // y"}');
  });

  it('reads an empty file as {}', () => {
    expect(parseConfig('')).toEqual({});
  });

  it('leaves $schema out of what refresh reports', () => {
    expect(readDeclared({ $schema: SCHEMA_URL, model: 'a' })).toEqual({ model: 'a' });
  });

  it('sets keys, keeps the others and adds $schema', () => {
    expect(updateConfig({ theme: 'dark', model: 'a' }, { model: 'b' })).toEqual({ $schema: SCHEMA_URL, theme: 'dark', model: 'b' });
  });

  it('removes keys', () => {
    expect(updateConfig({ $schema: SCHEMA_URL, model: 'a', update: 'auto' }, {}, ['update'])).toEqual({ $schema: SCHEMA_URL, model: 'a' });
  });

  it('edits opencode.json, or opencode.jsonc when only that exists', async () => {
    const [json, jsonc] = configPaths('/home/ada');
    expect(json).toBe('/home/ada/.config/opencode/opencode.json');
    expect(await findConfigPath(async () => false, '/home/ada')).toBe(json);
    expect(await findConfigPath(async (f) => f === jsonc, '/home/ada')).toBe(jsonc);
    expect(await findConfigPath(async () => true, '/home/ada')).toBe(json);
  });
});
