import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { readZipEntry } from '../winget-utils.js';

/**
 * winget's own index of the community repository (what `winget search` reads): an msix (a zip) holding a SQLite
 * database with a row per package. It has no download counts, so the ids are suggested alphabetically.
 */
const SOURCE_URL = 'https://cdn.winget.microsoft.com/cache/source2.msix';

export default async function loadWingetPackages(): Promise<string[]> {
  const response = await fetch(SOURCE_URL);
  if (!response.ok) {
    throw new Error(`Unable to download winget's index: ${response.status} ${response.statusText}`);
  }

  const index = readZipEntry(Buffer.from(await response.arrayBuffer()), 'Public/index.db');
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'winget-index-'));
  const file = path.join(dir, 'index.db');

  try {
    await fs.writeFile(file, index);
    // node:sqlite (Node 22.13+) isn't in this project's @types/node
    const { DatabaseSync } = await import('node:sqlite' as string);
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      const rows = db.prepare('SELECT id FROM packages ORDER BY id COLLATE NOCASE').all() as Array<{ id: string }>;
      return rows.map((row) => row.id);
    } finally {
      db.close();
    }
  } finally {
    await fs.rm(dir, { force: true, recursive: true });
  }
}
