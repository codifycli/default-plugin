import fs from 'node:fs/promises';

/**
 * Runs `action` with the given files and folders moved aside, and puts them back afterwards, also when it fails.
 *
 * Utils.uninstallViaPkgMgr uninstalls casks with `--zap`, which deletes what the cask calls the app's leftovers. For an
 * editor that includes the user's settings and saved conversations, which an uninstall shouldn't take with it.
 */
export async function keepingPaths<T>(paths: string[], action: () => Promise<T>): Promise<T> {
  const moved: Array<{ from: string; to: string }> = [];
  try {
    for (const from of paths) {
      const to = `${from}.kept-by-codify`;
      if (await exists(from)) {
        await fs.rename(from, to);
        moved.push({ from, to });
      }
    }

    return await action();
  } finally {
    for (const { from, to } of moved) {
      await fs.rename(to, from);
    }
  }
}

async function exists(file: string): Promise<boolean> {
  return fs.lstat(file).then(() => true, () => false);
}
