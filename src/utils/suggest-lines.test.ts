import { describe, expect, it } from 'vitest';

import { matchingLines } from './suggest-lines.js';

describe('matchingLines', () => {
  it('lists every line once when nothing is typed', () => {
    expect(matchingLines('default\r\ndev\n\ndev\n', '')).toEqual(['default', 'dev']);
  });

  it('puts the values starting with what is typed first', () => {
    expect(matchingLines('my-prod\nstaging\nProd', 'prod')).toEqual(['Prod', 'my-prod']);
  });
});
