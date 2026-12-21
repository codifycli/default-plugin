import { getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { condaDirectories } from './conda-utils.js';

/** The folder conda is installed in (what `conda info --base` prints), or undefined when it isn't installed. */
export async function findCondaDirectory(): Promise<string | undefined> {
  // conda's shell hook sets CONDA_EXE, also for an install in an unusual folder
  const { data } = await getPty().spawnSafe('echo "conda=$CONDA_EXE"', { interactive: true });
  const executable = data?.match(/conda=(\/.*\/bin\/conda)\s*$/m)?.[1];
  const candidates = [
    ...(executable ? [path.dirname(path.dirname(executable))] : []),
    ...condaDirectories(os.homedir()),
  ];

  for (const directory of candidates) {
    if (await fs.stat(path.join(directory, 'bin', 'conda')).catch(() => null)) {
      return directory;
    }
  }

  return undefined;
}

/** The conda executable. A full path, so it works before a new shell has loaded conda's hook. */
export async function requireConda(): Promise<string> {
  const directory = await findCondaDirectory();
  if (!directory) {
    throw new Error('conda isn\'t installed.');
  }

  return path.join(directory, 'bin', 'conda');
}
