import { describe, expect, it } from 'vitest';

import {
  DENO_RC_LINE_REGEXES,
  denoInstallDir,
  denoTarget,
  hasDenoOnPath,
  installKind,
  parseDenoVersion,
  rcLines,
  releaseUrl,
  versionFromTag,
} from './deno-utils.js';

describe('deno utils', () => {
  it('finds the install folder', () => {
    expect(denoInstallDir({}, '/home/ada')).toBe('/home/ada/.deno');
    expect(denoInstallDir({ DENO_INSTALL: '~/tools/deno' }, '/home/ada')).toBe('/home/ada/tools/deno');
    expect(denoInstallDir({ DENO_INSTALL: '/opt/deno' }, '/home/ada')).toBe('/opt/deno');
  });

  it('picks the release build like the install script', () => {
    expect(denoTarget('darwin', 'arm64')).toBe('aarch64-apple-darwin');
    expect(denoTarget('darwin', 'x64', true)).toBe('aarch64-apple-darwin');
    expect(denoTarget('darwin', 'x64')).toBe('x86_64-apple-darwin');
    expect(denoTarget('linux', 'x64')).toBe('x86_64-unknown-linux-gnu');
    expect(denoTarget('linux', 'arm64')).toBe('aarch64-unknown-linux-gnu');
    expect(() => denoTarget('linux', 'ia32')).toThrow(/no release/);
    expect(() => denoTarget('win32', 'x64')).toThrow(/no release/);
  });

  it('builds release URLs', () => {
    expect(releaseUrl('x86_64-unknown-linux-gnu')).toBe('https://github.com/denoland/deno/releases/latest/download/deno-x86_64-unknown-linux-gnu.zip');
    expect(releaseUrl('aarch64-apple-darwin', '2.5.6')).toBe('https://github.com/denoland/deno/releases/download/v2.5.6/deno-aarch64-apple-darwin.zip');
  });

  it('reads versions', () => {
    expect(versionFromTag('v2.5.6')).toBe('2.5.6');
    expect(versionFromTag('https://github.com/denoland/deno/releases/tag/v2.1.0')).toBe('2.1.0');
    expect(versionFromTag('https://github.com/denoland/deno/releases')).toBeNull();
    expect(versionFromTag('std/0.200.0')).toBeNull();

    const output = 'deno 2.5.6 (stable, release, aarch64-apple-darwin)\nv8 14.0.365.5-rusty\ntypescript 5.9.2\n';
    expect(parseDenoVersion(output)).toBe('2.5.6');
    expect(parseDenoVersion('command not found: deno')).toBeNull();
  });

  it('writes and finds the startup file lines', () => {
    const lines = rcLines('/home/ada/.deno', '/home/ada');
    expect(lines).toEqual(['# deno', 'export DENO_INSTALL="$HOME/.deno"', 'export PATH="$DENO_INSTALL/bin:$PATH"']);
    expect(rcLines('/opt/deno', '/home/ada')[1]).toBe('export DENO_INSTALL="/opt/deno"');

    expect(hasDenoOnPath(lines.join('\n'))).toBe(true);
    expect(hasDenoOnPath('export PATH="$HOME/.deno/bin:$PATH"')).toBe(true);
    expect(hasDenoOnPath('. "$HOME/.deno/env"')).toBe(true);
    expect(hasDenoOnPath('# export PATH="$HOME/.deno/bin:$PATH"')).toBe(false);
    expect(hasDenoOnPath('export PATH="$HOME/.bun/bin:$PATH"')).toBe(false);

    // Every line Codify or the install script writes is removed on destroy
    for (const line of [...lines, '. "$HOME/.deno/env"', 'source "/home/ada/.deno/env"']) {
      expect(DENO_RC_LINE_REGEXES.some((r) => r.test(line))).toBe(true);
    }

    expect(DENO_RC_LINE_REGEXES.some((r) => r.test('export PATH="$HOME/.cargo/bin:$PATH"'))).toBe(false);
  });

  it('tells installs apart', () => {
    expect(installKind('/home/ada/.deno/bin/deno', '/home/ada/.deno')).toBe('deno-install');
    expect(installKind('/opt/homebrew/Cellar/deno/2.5.6/bin/deno', '/Users/ada/.deno')).toBe('homebrew');
    expect(installKind('/usr/local/lib/node_modules/deno/bin/deno', '/home/ada/.deno')).toBe('npm');
    expect(installKind('/usr/bin/deno', '/home/ada/.deno')).toBe('other');
    expect(installKind('/home/ada/.denoland/bin/deno', '/home/ada/.deno')).toBe('other');
  });
});
