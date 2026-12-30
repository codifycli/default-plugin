import { describe, expect, it } from 'vitest';

import { plainPackageNames } from './system-packages.js';

describe('system packages', () => {
  it('passes package names through unquoted', () => {
    expect(plainPackageNames(['cmake', 'ninja', 'gcc14', 'libstdc++', 'python-pipx'])).toEqual(['cmake', 'ninja', 'gcc14', 'libstdc++', 'python-pipx']);
  });

  it('refuses names a shell would read as more than a name', () => {
    expect(() => plainPackageNames(['ninja; rm -rf ~'])).toThrow('Invalid package name');
    expect(() => plainPackageNames(["'ninja'"])).toThrow('Invalid package name');
  });
});
