import { describe, expect, it } from 'vitest';

import { defaultTriplet, isSamePackage, parsePackageSpec, parseVcpkgList, vcpkgShellRcLines } from './vcpkg-utils.js';

describe('vcpkg utils', () => {
  it('picks the default triplet', () => {
    expect(defaultTriplet('linux', 'x64')).toBe('x64-linux');
    expect(defaultTriplet('linux', 'arm64')).toBe('arm64-linux');
    expect(defaultTriplet('darwin', 'arm64')).toBe('arm64-osx');
    expect(defaultTriplet('darwin', 'x64')).toBe('x64-osx');
    expect(defaultTriplet('linux', 'x64', { VCPKG_DEFAULT_TRIPLET: 'x64-linux-dynamic' })).toBe('x64-linux-dynamic');
  });

  it('parses vcpkg list', () => {
    const output = [
      'curl:x64-linux                                    8.10.1#1         A library for transferring data with URLs',
      'curl[ssl]:x64-linux                                                 SSL support',
      'fmt:x64-linux                                     11.0.2#1         {fmt} is an open-source formatting library',
      'zlib:x64-linux-dynamic                            1.3.1            A compression library',
      'vcpkg-cmake:x64-linux                             2024-04-23',
      '',
    ].join('\n');

    expect(parseVcpkgList(output, 'x64-linux')).toEqual(['curl', 'fmt', 'zlib:x64-linux-dynamic', 'vcpkg-cmake']);
    expect(parseVcpkgList('No packages are installed. Did you mean `search`?', 'x64-linux')).toEqual([]);
  });

  it('parses package specs', () => {
    expect(parsePackageSpec('fmt')).toEqual({ name: 'fmt', triplet: undefined });
    expect(parsePackageSpec('curl[ssl,http2]:x64-linux')).toEqual({ name: 'curl', triplet: 'x64-linux' });
  });

  it('compares packages with and without the default triplet', () => {
    expect(isSamePackage('fmt', 'fmt', 'x64-linux')).toBe(true);
    expect(isSamePackage('fmt:x64-linux', 'fmt', 'x64-linux')).toBe(true);
    expect(isSamePackage('curl[ssl]', 'curl', 'x64-linux')).toBe(true);
    expect(isSamePackage('fmt:x64-linux-dynamic', 'fmt', 'x64-linux')).toBe(false);
    expect(isSamePackage('fmt', 'spdlog', 'x64-linux')).toBe(false);
  });

  it('builds the shell startup lines', () => {
    expect(vcpkgShellRcLines('/home/me/vcpkg')).toEqual(['export VCPKG_ROOT="/home/me/vcpkg"', 'export PATH="$VCPKG_ROOT:$PATH"']);
  });
});
