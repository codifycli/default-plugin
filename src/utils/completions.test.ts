import { describe, expect, it } from 'vitest';

import { byPopularity, sortByRanking } from './completions.js';

describe('completions', () => {
  it('sorts names by the ranking and keeps unranked names after them, in their order', () => {
    expect(sortByRanking(['a', 'jq', 'b', 'gh', 'c'], ['gh', 'node', 'jq', 'gh'])).toEqual(['gh', 'jq', 'a', 'b', 'c']);
  });

  it('marks a list as ranked', () => {
    expect(byPopularity(['gh', 'jq'])).toEqual({ ranked: ['gh', 'jq'] });
  });
});
