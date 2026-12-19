import { describe, expect, it } from 'vitest';

import { LLVM_VERSIONS, llvmBasePackages, llvmPathLine, readLlvmPathLine } from './llvm-packages.js';
import { parseMajorsFromPackages } from '../major-versions.js';

describe('llvm packages', () => {
  it('installs clang and its tools with each package manager', () => {
    expect(llvmBasePackages('brew')).toEqual(['llvm']);
    expect(llvmBasePackages('apt')).toContain('clang-format');
    expect(llvmBasePackages('dnf')).toContain('clang-tools-extra');
    expect(llvmBasePackages('pacman')).toEqual(['clang', 'lld', 'lldb']);
  });

  it('maps a major version to packages', () => {
    expect(LLVM_VERSIONS.versionPackages('brew', '18')).toEqual(['llvm@18']);
    expect(LLVM_VERSIONS.versionPackages('apt', '18')).toEqual(['clang-18', 'clang-format-18', 'clang-tidy-18', 'clangd-18', 'lld-18', 'lldb-18']);
    expect(LLVM_VERSIONS.versionPackages('dnf', '18')).toEqual(['clang18', 'llvm18']);
    expect(LLVM_VERSIONS.versionPackages('pacman', '18')).toEqual(['clang18', 'llvm18']);
  });

  it('finds installed versions in a package list', () => {
    const parse = (pm: 'apt' | 'brew' | 'dnf' | 'pacman', names: string[]) => parseMajorsFromPackages(LLVM_VERSIONS.versionPackagePattern(pm), names);
    expect(parse('apt', ['clang', 'clang-18', 'clang-format-18', 'clang-tools-18', 'clang-17'])).toEqual(['18', '17']);
    expect(parse('brew', ['llvm', 'llvm@17'])).toEqual(['17']);
    expect(parse('dnf', ['clang', 'clang18', 'clang18-libs'])).toEqual(['18']);
    expect(parse('pacman', ['clang', 'clang18', 'llvm18-libs'])).toEqual(['18']);
  });

  it('writes and reads the PATH line', () => {
    const bin = '/opt/homebrew/opt/llvm/bin';
    expect(llvmPathLine(bin, true)).toBe('export PATH="/opt/homebrew/opt/llvm/bin:$PATH"');
    expect(llvmPathLine(bin, false)).toBe('export PATH="$PATH:/opt/homebrew/opt/llvm/bin"');

    expect(readLlvmPathLine(`alias ll='ls -l'\n${llvmPathLine(bin, true)}\n`, bin)).toEqual({ overrideAppleClang: true });
    expect(readLlvmPathLine(`  ${llvmPathLine(bin, false)}`, bin)).toEqual({ overrideAppleClang: false });
    expect(readLlvmPathLine('# export PATH="/opt/homebrew/opt/llvm/bin:$PATH"', bin)).toBeUndefined();
    expect(readLlvmPathLine('', bin)).toBeUndefined();
  });
});
