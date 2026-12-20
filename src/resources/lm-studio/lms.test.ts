import { describe, expect, it } from 'vitest';

import { lmsBinary, normalizeModelKey, parseLmsList } from './lms.js';

describe('lms helpers', () => {
  it('finds lms in ~/.lmstudio/bin', () => {
    expect(lmsBinary('/home/ada')).toBe('/home/ada/.lmstudio/bin/lms');
  });

  it('compares models without their variant or case', () => {
    expect(normalizeModelKey('qwen/qwen3-8b@q4_k_m')).toBe('qwen/qwen3-8b');
    expect(normalizeModelKey(' Qwen/Qwen3-8B ')).toBe('qwen/qwen3-8b');
  });

  it('reads the LLMs from lms ls --json, without embedding models', () => {
    const output = JSON.stringify([
      { type: 'llm', modelKey: 'qwen/qwen3-1.7b', path: 'qwen/qwen3-1.7b' },
      { type: 'embedding', modelKey: 'text-embedding-nomic-embed-text-v1.5' },
      { type: 'llm', modelKey: 'openai/gpt-oss-20b' },
    ]);
    expect(parseLmsList(output)).toEqual(['qwen/qwen3-1.7b', 'openai/gpt-oss-20b']);
    expect(parseLmsList(`Waking up LM Studio...\n${output}`)).toEqual(['qwen/qwen3-1.7b', 'openai/gpt-oss-20b']);
    expect(parseLmsList('')).toEqual([]);
  });
});
