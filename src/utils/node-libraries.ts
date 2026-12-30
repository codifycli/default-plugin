import { getPty, PackageManager, SpawnStatus, Utils } from '@codifycli/plugin-core';

/**
 * The official Node.js builds (what nvm and fnm download) link libatomic.so.1. Arch splits GCC's runtime libraries
 * into separate packages (libgcc, libstdc++, libatomic...) and a minimal install doesn't have libatomic, so node
 * fails to start with "error while loading shared libraries: libatomic.so.1". Other distributions ship it with the
 * base system.
 */
export async function ensureNodeLibraries(): Promise<void> {
  if (!Utils.isArchBased()) {
    return;
  }

  const $ = getPty();
  const { status } = await $.spawnSafe('pacman -Q libatomic');
  if (status === SpawnStatus.SUCCESS) {
    return;
  }

  Utils.log('Installing libatomic with pacman: the Node.js builds that nvm and fnm download need it.');
  await Utils.installViaPkgMgr('libatomic', undefined, PackageManager.PACMAN);
}
