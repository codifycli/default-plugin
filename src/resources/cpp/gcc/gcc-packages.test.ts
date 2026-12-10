import { describe, expect, it } from 'vitest';

import { GCC_VERSIONS, gccBasePackages } from './gcc-packages.js';
import { parseMajorsFromPackages } from '../major-versions.js';

describe('gcc packages', () => {
  it('installs the default compilers with each package manager', () => {
    expect(gccBasePackages('brew')).toEqual(['gcc']);
    expect(gccBasePackages('apt')).toEqual(['build-essential']);
    expect(gccBasePackages('dnf')).toEqual(['gcc', 'gcc-c++', 'make']);
  });

  it('maps a major version to packages', () => {
    expect(GCC_VERSIONS.versionPackages('brew', '13')).toEqual(['gcc@13']);
    expect(GCC_VERSIONS.versionPackages('apt', '13')).toEqual(['gcc-13', 'g++-13']);
    expect(GCC_VERSIONS.versionPackages('dnf', '13')).toEqual(['gcc-toolset-13-gcc', 'gcc-toolset-13-gcc-c++']);
  });

  it('finds installed versions in a package list', () => {
    const parse = (pm: 'apt' | 'brew' | 'dnf', names: string[]) => parseMajorsFromPackages(GCC_VERSIONS.versionPackagePattern(pm), names);
    expect(parse('apt', ['g++-13', 'gcc-13', 'g++-13-x86-64-linux-gnu', 'g++', 'g++-12'])).toEqual(['13', '12']);
    expect(parse('brew', ['gcc', 'gcc@12', 'gcc@14'])).toEqual(['12', '14']);
    expect(parse('dnf', ['gcc-toolset-13-gcc-c++', 'gcc-toolset-13-gcc', 'gcc-c++'])).toEqual(['13']);
  });

  it('asks Homebrew for the default version on macOS', () => {
    expect(GCC_VERSIONS.defaultVersionCommand('brew')).toBe('brew list --formula --versions gcc');
    expect(GCC_VERSIONS.defaultVersionCommand('apt')).toBe('gcc -dumpversion');
  });
});
