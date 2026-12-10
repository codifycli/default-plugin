import { describe, expect, it } from 'vitest';

import { parseMajorsFromPackages, parseMajorVersion, sortMajors } from './major-versions.js';

describe('major versions', () => {
  it('parses the major version from version output', () => {
    expect(parseMajorVersion('13\n')).toBe('13');
    expect(parseMajorVersion('11.4.0')).toBe('11');
    expect(parseMajorVersion('18.1.3\n')).toBe('18');
    expect(parseMajorVersion('gcc 15.1.0')).toBe('15');
    expect(parseMajorVersion('llvm 20.1.8')).toBe('20');
    expect(parseMajorVersion('')).toBeUndefined();
  });

  it('sorts majors newest first without duplicates', () => {
    expect(sortMajors(['9', '13', '13', '12'])).toEqual(['13', '12', '9']);
  });

  it('finds majors in package names', () => {
    expect(parseMajorsFromPackages(/^gcc@(\d+)$/, ['gcc', 'gcc@12', 'gcc@14', 'gcc@14.1'])).toEqual(['12', '14']);
  });
});
