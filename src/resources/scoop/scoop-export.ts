import { getPty, psQuote } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { ScoopExport, parseScoopExport, scoopCommand } from './scoop-utils.js';

/** Runs `scoop export` into a file (a long pty output can lose its end) and parses it */
export async function scoopExport(): Promise<ScoopExport> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codify-scoop-'));
  const file = path.join(dir, 'export.json');
  try {
    const { data, exitCode } = await getPty().spawnSafe(
      `${scoopCommand(['export'])} | Set-Content -Encoding UTF8 -LiteralPath ${psQuote(file)}`,
    );
    if (exitCode !== 0) {
      throw new Error(`Unable to list what Scoop installed (scoop export):\n${data}`);
    }

    return parseScoopExport(await fs.readFile(file, 'utf8'));
  } finally {
    await fs.rm(dir, { force: true, recursive: true });
  }
}
