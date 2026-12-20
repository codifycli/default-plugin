import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { absoluteDirectory, parseOverrideList, sameDirectory, toolchainMatches } from './toolchain-overrides-parameter.js';

describe('toolchain overrides', () => {
  it('parses rustup override list, also for folders that do not exist yet', () => {
    const output = [
      '/home/ada/projects/meetily\t1.99.1-x86_64-unknown-linux-gnu',
      '/home/ada/new project (not a directory)  \tnightly-2026-06-01-x86_64-unknown-linux-gnu',
      '',
      'info: you may remove overrides for non-existent directories with',
      '`rustup override unset --nonexistent`',
    ].join('\n');
    expect(parseOverrideList(output)).toEqual([
      { directory: '/home/ada/projects/meetily', toolchain: '1.99.1-x86_64-unknown-linux-gnu' },
      { directory: '/home/ada/new project', toolchain: 'nightly-2026-06-01-x86_64-unknown-linux-gnu' },
    ]);
    expect(parseOverrideList('no overrides')).toEqual([]);
  });

  it('matches a toolchain without its host triple', () => {
    expect(toolchainMatches('1.99.1', '1.99.1-x86_64-unknown-linux-gnu')).toBe(true);
    expect(toolchainMatches('1.99.1', '1.99.10-x86_64-unknown-linux-gnu')).toBe(false);
    expect(toolchainMatches('nightly-2026-06-01', 'nightly-2026-06-01-aarch64-apple-darwin')).toBe(true);
    expect(toolchainMatches('stable', 'stable')).toBe(true);
  });

  it('compares folders as absolute paths, with ~ expanded', () => {
    expect(absoluteDirectory('~/projects/meetily')).toBe(path.join(os.homedir(), 'projects/meetily'));
    expect(sameDirectory('~/projects/meetily', path.join(os.homedir(), 'projects', 'meetily', '.'))).toBe(true);
    expect(sameDirectory('~/projects/a', '~/projects/b')).toBe(false);
  });
});
