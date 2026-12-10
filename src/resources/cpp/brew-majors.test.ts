import { describe, expect, it } from 'vitest';

import { brewMajors } from './brew-majors.js';

describe('brewMajors', () => {
  it('combines the current version with the versioned formulae, newest first', () => {
    expect(brewMajors('gcc', '16.2.0', ['gcc@15', 'gcc@14', 'gcc@9'])).toEqual(['16', '15', '14', '9']);
    expect(brewMajors('llvm', '23.1.7', ['llvm@22', 'llvm@22', 'clang-format'])).toEqual(['23', '22']);
    expect(brewMajors('gcc', undefined, [])).toEqual([]);
  });
});
