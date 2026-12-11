import { describe, expect, it } from 'vitest';

import { diffItems, pickDeclared } from './database-items.js';
import { lastJsonLine, parseBrewServiceInfo } from './services.js';

describe('diffItems', () => {
  const same = (a: { name: string }, b: { name: string }) => a.name === b.name;

  it('finds what to create, change and remove', () => {
    const result = diffItems(
      [{ name: 'a' }, { name: 'b', owner: 'x' }],
      [{ name: 'b', owner: 'y' }, { name: 'c' }],
      same,
    );

    expect(result).toEqual({
      create: [{ name: 'a' }],
      remove: [{ name: 'c' }],
      update: [{ current: { name: 'b', owner: 'y' }, desired: { name: 'b', owner: 'x' } }],
    });
  });

  it('ignores undefined fields', () => {
    expect(diffItems([{ name: 'a', owner: undefined }], [{ name: 'a' }], same).update).toEqual([]);
  });
});

describe('pickDeclared', () => {
  it('keeps the fields the desired item has', () => {
    expect(pickDeclared({ a: 1, b: 2, c: 3 }, { a: 0, c: 0 } as { a: number; b?: number; c: number }, ['a', 'b', 'c'])).toEqual({ a: 1, c: 3 });
  });
});

describe('service helpers', () => {
  it('reads brew services info', () => {
    expect(parseBrewServiceInfo('[{"name":"redis","running":true,"registered":false}]')).toEqual({ registered: false, running: true });
    expect(parseBrewServiceInfo('nothing')).toBeNull();
  });

  it('finds the JSON line in noisy output', () => {
    expect(lastJsonLine('Warning: something\n{"a":1}\n')).toEqual({ a: 1 });
    expect(lastJsonLine('[1,2]\r\n')).toEqual([1, 2]);
    expect(lastJsonLine('no json')).toBeUndefined();
  });
});
