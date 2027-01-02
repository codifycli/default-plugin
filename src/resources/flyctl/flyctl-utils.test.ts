import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { flyctlBinDir, flyctlHome } from './flyctl-utils.js';

describe('flyctl paths', () => {
  it('installs into ~/.fly/bin by default', () => {
    expect(flyctlHome('/home/ada', {})).toBe(path.join('/home/ada', '.fly'));
    expect(flyctlBinDir('/home/ada', {})).toBe(path.join('/home/ada', '.fly', 'bin'));
  });

  it('follows FLYCTL_INSTALL like the install script', () => {
    expect(flyctlHome('/home/ada', { FLYCTL_INSTALL: '/opt/fly' })).toBe('/opt/fly');
    expect(flyctlBinDir('/home/ada', { FLYCTL_INSTALL: '/opt/fly' })).toBe(path.join('/opt/fly', 'bin'));
  });
});
