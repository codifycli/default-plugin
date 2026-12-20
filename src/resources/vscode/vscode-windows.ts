import path from 'node:path';

import { WindowsFolders } from '../../utils/windows-paths.js';

/** VS Code's winget id (the user installer, which needs no administrator rights) */
export const VSCODE_WINGET_ID = 'Microsoft.VisualStudioCode';

/** Where VS Code's user installer puts it, the folder winget installs it to */
export function vscodeUserInstallDir(folders: WindowsFolders): string {
  return path.win32.join(folders.localAppData, 'Programs', 'Microsoft VS Code');
}

/**
 * The `code.cmd` launchers VS Code can have on Windows: the user install first, then the install for every user
 * (`Program Files`). The launcher, not Code.exe: it runs the CLI (`--list-extensions`) instead of opening a window.
 */
export function vscodeCodeCmdCandidates(folders: WindowsFolders): string[] {
  return [
    path.win32.join(vscodeUserInstallDir(folders), 'bin', 'code.cmd'),
    path.win32.join(folders.programFiles, 'Microsoft VS Code', 'bin', 'code.cmd'),
  ];
}

/** VS Code's settings.json on Windows (`%APPDATA%\Code\User\settings.json`) */
export function vscodeWindowsSettingsPath(folders: WindowsFolders): string {
  return path.win32.join(folders.appData, 'Code', 'User', 'settings.json');
}

/**
 * Whether a `code.cmd` found on the Path is VS Code's. Cursor and other VS Code forks ship a `code.cmd` too, in their
 * own folders.
 */
export function isVscodeLauncher(source: string): boolean {
  return /[/\\]microsoft vs code[/\\]bin[/\\]code\.cmd$/i.test(source.trim());
}
