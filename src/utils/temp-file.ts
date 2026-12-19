import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

/**
 * Writes `contents` to a file only the current user (and root) can read, runs `fn` with its path and deletes it. Used
 * to give SQL and passwords to a command through a file (`psql < file`), so they never appear on a command line, in
 * the process list or in the CLI's command preview.
 */
export async function withTempFile<T>(contents: string, fn: (file: string) => Promise<T>): Promise<T> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-'));
  const file = path.join(dir, 'input');

  try {
    await fs.writeFile(file, contents, { encoding: 'utf8', mode: 0o600 });
    return await fn(file);
  } finally {
    await fs.rm(dir, { force: true, recursive: true });
  }
}
