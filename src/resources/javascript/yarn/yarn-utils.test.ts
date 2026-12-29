import { describe, expect, it } from 'vitest';

import { compareVersions, corepackSpec, installKind, mergeReleases, parseYarnVersion } from './yarn-utils.js';

describe('yarn utils', () => {
  it('merges Yarn Classic and Berry releases, newest first', () => {
    const classic = ['0.27.5', '1.22.21', '1.22.22', '2.0.0-rc.1', '1.23.0-0'];
    const berry = ['2.4.3', '3.8.7', '4.12.0', '4.9.1', '4.13.0-rc.1'];
    expect(mergeReleases(classic, berry)).toEqual(['4.12.0', '4.9.1', '3.8.7', '2.4.3', '1.22.22', '1.22.21', '0.27.5']);
  });

  it('compares versions by segment', () => {
    expect(compareVersions('4.10.0', '4.9.3')).toBeGreaterThan(0);
    expect(compareVersions('1.22.22', '1.22.22')).toBe(0);
    expect(compareVersions('1.22.22', '4.0.0')).toBeLessThan(0);
  });

  it('reads the version yarn prints, after any Corepack message', () => {
    expect(parseYarnVersion('4.12.0\n')).toBe('4.12.0');
    expect(parseYarnVersion('! Corepack is about to download https://repo.yarnpkg.com/4.12.0/packages/yarnpkg-cli/bin/yarn.js\n4.12.0')).toBe('4.12.0');
    expect(parseYarnVersion('1.22.22')).toBe('1.22.22');
    expect(parseYarnVersion('command not found')).toBeUndefined();
  });

  it('tells where yarn came from', () => {
    expect(installKind('/home/ada/.nvm/versions/node/v24.11.1/lib/node_modules/corepack/dist/yarn.js')).toBe('corepack');
    expect(installKind('/opt/homebrew/Cellar/corepack/0.34.0/libexec/lib/node_modules/corepack/dist/yarn.js')).toBe('corepack');
    expect(installKind('/opt/homebrew/Cellar/yarn/1.22.22/libexec/bin/yarn.js')).toBe('homebrew');
    expect(installKind('/usr/local/lib/node_modules/yarn/bin/yarn.js')).toBe('npm');
    expect(installKind('/usr/bin/yarnpkg')).toBe('unknown');
    expect(installKind('')).toBe('unknown');
  });

  it('builds the Corepack package spec', () => {
    expect(corepackSpec(undefined)).toBe('yarn@stable');
    expect(corepackSpec('')).toBe('yarn@stable');
    expect(corepackSpec('4.12.0')).toBe('yarn@4.12.0');
    expect(corepackSpec('1.22.22')).toBe('yarn@1.22.22');
  });
});
