import { describe, expect, it } from 'vitest';

import { findToken } from './huggingface-cli-auth.js';

describe('findToken', () => {
  it('finds the token among hints', () => {
    expect(findToken('Hint: The `hf-cli` skill is not installed.\nhf_abcDEF123\n')).toBe('hf_abcDEF123');
  });

  it('returns undefined without a token', () => {
    expect(findToken('Error: Not logged in.')).toBeUndefined();
  });
});
