import { describe, expect, it } from 'vitest';

import { newestFromEndOfLife, newestGoRelease } from './runtime-releases.js';

describe('runtime releases', () => {
  it('takes the newest release of the newest cycle from endoflife.date', () => {
    expect(newestFromEndOfLife([
      { cycle: '3.15', latest: '3.15.3' },
      { cycle: '3.14', latest: '3.14.11' },
    ])).toEqual({ latest: '3.15.3' });
  });

  it('takes the newest stable release from go.dev', () => {
    expect(newestGoRelease([
      { version: 'go1.28rc1', stable: false },
      { version: 'go1.27.5', stable: true },
      { version: 'go1.26.9', stable: true },
    ])).toEqual({ latest: '1.27.5' });
  });
});
