import { SpawnOptions, Utils } from '@codifycli/plugin-core';

/** Git for Windows' winget id */
export const GIT_WINGET_ID = 'Git.Git';

/**
 * Options for git commands during an apply. On Windows git may have been installed earlier in the same apply (winget
 * adds it to the Path in the registry), so the environment is reloaded first. Elsewhere nothing changes.
 */
export function gitSpawnOptions(windows = Utils.isWindows()): SpawnOptions | undefined {
  return windows ? { interactive: true } : undefined;
}

/** The command that prints where git is: `which` on macOS and Linux, Get-Command in PowerShell */
export function whichGitCommand(windows = Utils.isWindows()): string {
  return windows
    ? '(Get-Command git -CommandType Application -ErrorAction Stop | Select-Object -First 1).Source'
    : 'which git';
}
