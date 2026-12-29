import { describe, expect, it } from 'vitest';

import { parseNvmLsDefault } from './global-parameter.js';

describe('parseNvmLsDefault', () => {
  it('reads the default version', () => {
    expect(parseNvmLsDefault('->     v26.15.1 *\n')).toBe('26.15.1');
  });

  it('skips tput errors printed before it', () => {
    expect(parseNvmLsDefault('tput: unknown terminal "diqNZw"\r\n->     v26.15.1 *\r\n')).toBe('26.15.1');
  });

  it('skips prereleases', () => {
    expect(parseNvmLsDefault('->     v27.0.0-alpha.0 *\n')).toBeNull();
  });

  it('reads system', () => {
    expect(parseNvmLsDefault('->       system *\n')).toBe('system');
  });

  it('returns null when there is no default', () => {
    expect(parseNvmLsDefault('N/A\n')).toBeNull();
    expect(parseNvmLsDefault('')).toBeNull();
  });
});
