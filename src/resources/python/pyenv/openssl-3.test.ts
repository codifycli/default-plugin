import { describe, expect, it } from 'vitest';

import { needsOpenSsl3, openSsl3BuildEnv } from './openssl-3.js';

describe('pyenv OpenSSL 3 builds', () => {
  it('builds CPython releases before 3.13 against OpenSSL 3', () => {
    expect(needsOpenSsl3('3.11')).toBe(true);
    expect(needsOpenSsl3('3.12.8')).toBe(true);
    expect(needsOpenSsl3('2.7.18')).toBe(true);
    expect(needsOpenSsl3('3.13')).toBe(false);
    expect(needsOpenSsl3('3.14.2')).toBe(false);
    expect(needsOpenSsl3('pypy3.10-7.3.17')).toBe(false);
    expect(needsOpenSsl3('miniconda3-latest')).toBe(false);
  });

  it('points the compiler and linker at the openssl-3 package', () => {
    expect(openSsl3BuildEnv()).toEqual({
      CPPFLAGS: '-I/usr/include/openssl-3',
      LDFLAGS: '-L/usr/lib/openssl-3 -Wl,-rpath,/usr/lib/openssl-3',
      PKG_CONFIG_PATH: '/usr/lib/openssl-3/pkgconfig',
    });
  });
});
