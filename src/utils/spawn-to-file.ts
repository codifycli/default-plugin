import { SpawnOptions, SpawnResult, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { shellArg } from './shell-escape.js';

/** The shell command that sends `command`'s stdout to `file`. Braces so a pipeline or `a; b` is redirected as a whole. */
export function redirectToFile(command: string, file: string): string {
  return `{ ${command}; } > ${shellArg(file)}`;
}

/**
 * Runs a command whose long output Codify parses (a remote list of versions) and reads its stdout from a temporary
 * file instead of the terminal. During an apply each command runs in its own PTY, and node-pty gives the reader 200 ms
 * after the shell exits before it closes the terminal, so the end of a long output is sometimes lost: the last lines
 * of `nvm ls-remote`, where the newest releases are. stderr still goes to the terminal, so errors show up as usual.
 */
export async function spawnToFile(
  command: string,
  options?: SpawnOptions,
): Promise<Pick<SpawnResult, 'data' | 'status'>> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-output-'));
  const file = path.join(dir, 'stdout');

  try {
    const { status } = await getPty().spawnSafe(redirectToFile(command, file), options);
    const data = await fs.readFile(file, 'utf8').catch(() => '');
    return { data: data.trim(), status };
  } finally {
    await fs.rm(dir, { force: true, recursive: true });
  }
}
