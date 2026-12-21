import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { keepingPaths } from './keep-paths.js';

describe('keepingPaths', () => {
  let directory: string;
  let settings: string;

  beforeEach(async () => {
    directory = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-keep-'));
    settings = path.join(directory, 'zed');
    await fs.mkdir(settings);
    await fs.writeFile(path.join(settings, 'settings.json'), '{}');
  });

  afterEach(() => fs.rm(directory, { recursive: true, force: true }));

  it('keeps a folder the action deletes', async () => {
    const result = await keepingPaths([settings, path.join(directory, 'missing')], async () => {
      expect(await fs.readdir(directory)).toEqual(['zed.kept-by-codify']);
      await fs.rm(settings, { recursive: true, force: true });
      return 'done';
    });

    expect(result).toBe('done');
    expect(await fs.readdir(directory)).toEqual(['zed']);
    expect(await fs.readdir(settings)).toEqual(['settings.json']);
  });

  it('puts it back when the action fails', async () => {
    await expect(keepingPaths([settings], () => Promise.reject(new Error('no')))).rejects.toThrow('no');
    expect(await fs.readdir(settings)).toEqual(['settings.json']);
  });
});
