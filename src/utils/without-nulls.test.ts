import { describe, expect, it } from 'vitest';

import { withoutNulls } from './without-nulls.js';

describe('withoutNulls', () => {
  it('drops null values and keeps the rest', () => {
    expect(withoutNulls({ a: null, b: 0, c: '', d: false, e: undefined, f: [] })).toEqual({ b: 0, c: '', d: false, e: undefined, f: [] });
  });
});
