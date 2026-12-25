import { describe, expect, it } from 'vitest';

import { defaultsArgs, fromDefaults, parseTypedValue, toDefaults } from './rectangle-utils.js';

describe('rectangle utils', () => {
  it('writes values with the right defaults type', () => {
    expect(defaultsArgs(true)).toEqual(['-bool', 'true']);
    expect(defaultsArgs(2)).toEqual(['-int', '2']);
    expect(defaultsArgs(0.9)).toEqual(['-float', '0.9']);
    expect(defaultsArgs('x')).toEqual(['-string', 'x']);
  });

  it('maps parameters to Rectangle preferences and back', () => {
    expect(toDefaults('shortcuts', 'recommended')).toEqual(['-bool', 'true']);
    expect(toDefaults('shortcuts', 'spectacle')).toEqual(['-bool', 'false']);
    expect(toDefaults('dragToSnap', true)).toEqual(['-int', '1']);
    expect(toDefaults('dragToSnap', false)).toEqual(['-int', '2']);
    expect(toDefaults('gapSize', 8)).toEqual(['-float', '8']);
    expect(toDefaults('launchOnLogin', true)).toEqual(['-bool', 'true']);

    expect(fromDefaults('shortcuts', '1')).toBe('recommended');
    expect(fromDefaults('shortcuts', '0')).toBe('spectacle');
    expect(fromDefaults('dragToSnap', '1')).toBe(true);
    expect(fromDefaults('dragToSnap', '2')).toBe(false);
    expect(fromDefaults('dragToSnap', '0')).toBeUndefined();
    expect(fromDefaults('gapSize', '8')).toBe(8);
    expect(fromDefaults('hideMenuBarIcon', '0')).toBe(false);
    expect(fromDefaults('launchOnLogin', undefined)).toBeUndefined();
  });

  it('parses typed defaults output', () => {
    expect(parseTypedValue('Type is boolean\n', '1\n')).toBe(true);
    expect(parseTypedValue('Type is integer', '2')).toBe(2);
    expect(parseTypedValue('Type is float', '0.9')).toBe(0.9);
    expect(parseTypedValue('Type is string', 'hello\n')).toBe('hello');
    expect(parseTypedValue('Type is dictionary', '{}')).toBeUndefined();
  });
});
