import { describe, expect, it } from 'vitest';

import {
  BUN_RC_LINE_REGEXES,
  bunInstallDir,
  bunTarget,
  hasBunOnPath,
  installKind,
  packageName,
  parseGlobalPackages,
  rcLines,
  releaseUrl,
  versionFromTag,
} from './bun-utils.js';

describe('bun utils', () => {
  it('finds the install folder', () => {
    expect(bunInstallDir({}, '/home/ada')).toBe('/home/ada/.bun');
    expect(bunInstallDir({ BUN_INSTALL: '~/tools/bun' }, '/home/ada')).toBe('/home/ada/tools/bun');
    expect(bunInstallDir({ BUN_INSTALL: '/opt/bun' }, '/home/ada')).toBe('/opt/bun');
  });

  it('picks the release build like the install script', () => {
    expect(bunTarget('darwin', { arch: 'arm64', avx2: false, rosetta: false })).toBe('darwin-aarch64');
    expect(bunTarget('darwin', { arch: 'x64', avx2: true, rosetta: true })).toBe('darwin-aarch64');
    expect(bunTarget('darwin', { arch: 'x64', avx2: true, rosetta: false })).toBe('darwin-x64');
    expect(bunTarget('darwin', { arch: 'x64', avx2: false, rosetta: false })).toBe('darwin-x64-baseline');
    expect(bunTarget('linux', { arch: 'x64', avx2: true, rosetta: false })).toBe('linux-x64');
    expect(bunTarget('linux', { arch: 'x64', avx2: false, rosetta: false })).toBe('linux-x64-baseline');
    expect(bunTarget('linux', { arch: 'arm64', avx2: false, rosetta: false })).toBe('linux-aarch64');
    expect(() => bunTarget('linux', { arch: 'ia32', avx2: false, rosetta: false })).toThrow(/no release/);
    expect(() => bunTarget('win32', { arch: 'x64', avx2: true, rosetta: false })).toThrow(/no release/);
  });

  it('builds release URLs', () => {
    expect(releaseUrl('linux-x64')).toBe('https://github.com/oven-sh/bun/releases/latest/download/bun-linux-x64.zip');
    expect(releaseUrl('darwin-aarch64', '1.2.3')).toBe('https://github.com/oven-sh/bun/releases/download/bun-v1.2.3/bun-darwin-aarch64.zip');
  });

  it('reads versions from tags', () => {
    expect(versionFromTag('bun-v1.3.4')).toBe('1.3.4');
    expect(versionFromTag('https://github.com/oven-sh/bun/releases/tag/bun-v1.2.21')).toBe('1.2.21');
    expect(versionFromTag('canary')).toBeNull();
  });

  it('writes and finds the startup file lines', () => {
    const lines = rcLines('/home/ada/.bun', '/home/ada');
    expect(lines).toEqual(['# bun', 'export BUN_INSTALL="$HOME/.bun"', 'export PATH="$BUN_INSTALL/bin:$PATH"']);
    expect(rcLines('/opt/bun', '/home/ada')[1]).toBe('export BUN_INSTALL="/opt/bun"');

    expect(hasBunOnPath(lines.join('\n'))).toBe(true);
    expect(hasBunOnPath('export PATH="$HOME/.bun/bin:$PATH"')).toBe(true);
    expect(hasBunOnPath('# export PATH="$HOME/.bun/bin:$PATH"')).toBe(false);
    expect(hasBunOnPath('export PATH="$HOME/.cargo/bin:$PATH"')).toBe(false);

    // Every line Codify or the install script writes is removed on destroy
    const script = ['# bun completions', '[ -s "/home/ada/.bun/_bun" ] && source "/home/ada/.bun/_bun"', ...lines];
    for (const line of script) {
      expect(BUN_RC_LINE_REGEXES.some((r) => r.test(line))).toBe(true);
    }

    expect(BUN_RC_LINE_REGEXES.some((r) => r.test('export PATH="$HOME/.cargo/bin:$PATH"'))).toBe(false);
  });

  it('tells installs apart', () => {
    expect(installKind('/home/ada/.bun/bin/bun', '/home/ada/.bun')).toBe('bun-install');
    expect(installKind('/opt/homebrew/Cellar/bun/1.2.3/bin/bun', '/Users/ada/.bun')).toBe('homebrew');
    expect(installKind('/usr/local/lib/node_modules/bun/bin/bun.exe', '/home/ada/.bun')).toBe('npm');
    expect(installKind('/usr/bin/bun', '/home/ada/.bun')).toBe('other');
    expect(installKind('/home/ada/.bunny/bin/bun', '/home/ada/.bun')).toBe('other');
  });

  it('parses global packages', () => {
    const output = [
      '/home/ada/.bun/install/global node_modules (3)',
      '├── @biomejs/biome@1.9.4',
      '├── cowsay@1.6.0',
      '└── typescript@5.7.2',
      '',
    ].join('\n');

    expect(parseGlobalPackages(output)).toEqual([
      { name: '@biomejs/biome', version: '1.9.4' },
      { name: 'cowsay', version: '1.6.0' },
      { name: 'typescript', version: '5.7.2' },
    ]);
    expect(parseGlobalPackages('error: No package.json was found')).toEqual([]);
    expect(packageName('@scope/pkg')).toBe('@scope/pkg');
    expect(packageName('pkg@^1')).toBe('pkg');
  });
});
