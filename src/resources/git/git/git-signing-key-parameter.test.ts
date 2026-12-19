import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { expandHome } from './git-signing-key-parameter.js';

describe('expandHome', () => {
  it('expands a leading ~', () => {
    expect(expandHome('~/.ssh/id_ed25519.pub')).toBe(path.join(os.homedir(), '.ssh/id_ed25519.pub'));
  });

  it('keeps absolute paths', () => {
    expect(expandHome('/keys/id_ed25519.pub')).toBe('/keys/id_ed25519.pub');
  });

  it('does not expand ~user', () => {
    expect(expandHome('~ada/key.pub')).toBe(path.resolve('~ada/key.pub'));
  });
});
