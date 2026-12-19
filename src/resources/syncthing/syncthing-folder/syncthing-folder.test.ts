import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { isSamePath } from './syncthing-folder.js';

describe('isSamePath', () => {
  it('matches a path written with ~ and the same absolute path', () => {
    expect(isSamePath('~/Sync', path.join(os.homedir(), 'Sync'))).toBe(true);
    expect(isSamePath(path.join(os.homedir(), 'Sync/'), '~/Sync')).toBe(true);
  });

  it('tells different folders apart', () => {
    expect(isSamePath('~/Sync', '~/Documents')).toBe(false);
    expect(isSamePath('~/Sync', '/tmp/Sync')).toBe(false);
  });
});
