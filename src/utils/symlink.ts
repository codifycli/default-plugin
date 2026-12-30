import { Utils } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';

/**
 * Windows needs to know whether a link points to a file or a directory (Unix doesn't). Node guesses from the target,
 * but only when the target already exists; a link to a directory created as a file link doesn't open.
 */
export async function symlinkType(target: string): Promise<'dir' | 'file'> {
  try {
    return (await fs.stat(target)).isDirectory() ? 'dir' : 'file';
  } catch {
    return 'file';
  }
}

export function windowsSymlinkPermissionMessage(linkPath: string): string {
  return `Windows didn't allow creating the symbolic link ${linkPath}. Creating symbolic links needs Developer Mode `
    + '(Settings > System > For developers > Developer Mode) or a terminal run as administrator. Turn on Developer Mode, '
    + 'then apply again.';
}

/** fs.symlink, with the link type Windows needs and an explanation when Windows refuses it */
export async function createSymlink(target: string, linkPath: string, windows = Utils.isWindows()): Promise<void> {
  if (!windows) {
    await fs.symlink(target, linkPath);
    return;
  }

  try {
    await fs.symlink(target, linkPath, await symlinkType(target));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'EPERM') {
      throw new Error(windowsSymlinkPermissionMessage(linkPath));
    }

    throw error;
  }
}
