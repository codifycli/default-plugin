import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createSymlink, symlinkType, windowsSymlinkPermissionMessage } from './symlink.js';

describe('symlinks', () => {
  let dir: string;
  beforeEach(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'symlink-test-'));
  });

  afterEach(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('tells directory links from file links', async () => {
    fs.writeFileSync(path.join(dir, 'file.txt'), '');
    expect(await symlinkType(dir)).toBe('dir');
    expect(await symlinkType(path.join(dir, 'file.txt'))).toBe('file');
    expect(await symlinkType(path.join(dir, 'missing'))).toBe('file');
  });

  it('creates links', async () => {
    await createSymlink(dir, path.join(dir, 'link'), false);
    expect(fs.readlinkSync(path.join(dir, 'link'))).toBe(dir);
  });

  it('explains Developer Mode when Windows refuses', () => {
    expect(windowsSymlinkPermissionMessage('C:\\Users\\dev\\.vimrc')).toContain('Developer Mode');
  });
});
