import fs from 'node:fs/promises';
import path from 'node:path';

/**
 * Names of the macOS app bundle. Cursor was renamed Grok Build: the `cursor` Homebrew cask now installs
 * `Grok Build.app` (cask `grok-build-app`), and installs made before the rename update themselves in place.
 */
export const CURSOR_APPLICATION_NAMES = ['Cursor.app', 'Grok Build.app'] as const;

/** The CLI inside the bundle, relative to it. Newer builds only ship `code` (Homebrew links it as `cursor`). */
const CLI_PATHS_IN_BUNDLE = [
  ['Contents', 'Resources', 'app', 'bin', 'cursor'],
  ['Contents', 'Resources', 'app', 'bin', 'code'],
];

export type Exists = (filePath: string) => Promise<boolean>;

export async function pathExists(filePath: string): Promise<boolean> {
  try {
    await fs.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** The installed Cursor (or Grok Build) app bundles in a directory. */
export async function findCursorApps(directory: string, exists: Exists = pathExists): Promise<string[]> {
  const found: string[] = [];
  for (const name of CURSOR_APPLICATION_NAMES) {
    const appPath = path.join(directory, name);
    if (await exists(appPath)) {
      found.push(appPath);
    }
  }

  return found;
}

/** The CLI of the first installed app bundle in a directory, or null when there is none. */
export async function findCursorCliInApps(directory: string, exists: Exists = pathExists): Promise<string | null> {
  for (const appPath of await findCursorApps(directory, exists)) {
    for (const cliPath of CLI_PATHS_IN_BUNDLE) {
      const candidate = path.join(appPath, ...cliPath);
      if (await exists(candidate)) {
        return candidate;
      }
    }
  }

  return null;
}

/** Cursor's winget id (Anysphere's installer for the user) */
export const CURSOR_WINGET_ID = 'Anysphere.Cursor';

/** Where Cursor's installer puts it on Windows: `%LOCALAPPDATA%\Programs\cursor` */
export function cursorWindowsInstallDir(localAppData: string): string {
  return path.win32.join(localAppData, 'Programs', 'cursor');
}

/** The CLI launchers of a Windows install, newest name first (builds after the rename only ship `code.cmd`) */
export function cursorWindowsCliCandidates(localAppData: string): string[] {
  const bin = path.win32.join(cursorWindowsInstallDir(localAppData), 'resources', 'app', 'bin');
  return [path.win32.join(bin, 'cursor.cmd'), path.win32.join(bin, 'code.cmd')];
}

/** Cursor's settings.json on Windows (`%APPDATA%\Cursor\User\settings.json`) */
export function cursorWindowsSettingsPath(appData: string): string {
  return path.win32.join(appData, 'Cursor', 'User', 'settings.json');
}
