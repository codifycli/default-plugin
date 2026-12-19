import { describe, expect, it } from 'vitest';

import { isLockError, parseInstalledPackages } from './install-parameter.js';

describe('pacman install parameter', () => {
  it('parses pacman -Qq output', () => {
    expect(parseInstalledPackages('git\nripgrep\n\n  fzf  \n')).toEqual(new Set(['git', 'ripgrep', 'fzf']));
    expect(parseInstalledPackages('')).toEqual(new Set());
  });

  it('recognises a locked database', () => {
    expect(isLockError('error: failed to init transaction (unable to lock database)\nerror: could not lock database: File exists')).toBe(true);
    expect(isLockError('error: target not found: not-a-package')).toBe(false);
  });
});
