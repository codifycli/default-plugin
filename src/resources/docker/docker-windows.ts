import { PackageManager, PkgMgrOptionsMap, psQuote } from '@codifycli/plugin-core';
import path from 'node:path';

import { WindowsFolders } from '../../utils/windows-paths.js';

/** Docker Desktop's winget id */
export const DOCKER_DESKTOP_WINGET_ID = 'Docker.DockerDesktop';

/** Docker Desktop's executable, installed for every user in Program Files */
export function dockerDesktopExe(folders: WindowsFolders): string {
  return path.win32.join(folders.programFiles, 'Docker', 'Docker', 'Docker Desktop.exe');
}

/**
 * winget options for Docker Desktop. Its installer takes `install --quiet` (what winget passes for a silent install)
 * and `--accept-license` (https://docs.docker.com/desktop/setup/install/windows-install/#install-from-the-command-line):
 * accepting the license replaces winget's arguments with both.
 */
export function dockerDesktopWingetOptions(acceptLicense: boolean): PkgMgrOptionsMap | undefined {
  return acceptLicense
    ? { [PackageManager.WINGET]: { flags: ['--override', psQuote('install --quiet --accept-license')] } }
    : undefined;
}

/** What Docker Desktop leaves in the user's folders: settings, the CLI's config and the WSL disk of its data */
export function dockerDesktopUserData(folders: WindowsFolders): string[] {
  return [
    path.win32.join(folders.userProfile, '.docker'),
    path.win32.join(folders.appData, 'Docker'),
    path.win32.join(folders.appData, 'Docker Desktop'),
    path.win32.join(folders.localAppData, 'Docker'),
  ];
}
