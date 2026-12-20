import { isSamePathEntry, splitPathList } from '@codifycli/plugin-core';

/** Expands `%NAME%` references in a Path entry from the environment (names without case, like Windows) */
export function expandWindowsEnv(entry: string, env: NodeJS.ProcessEnv = process.env): string {
  return entry.replaceAll(/%([^%]+)%/g, (reference, name: string) => {
    const key = Object.keys(env).find((k) => k.toLowerCase() === name.toLowerCase());
    return key === undefined ? reference : env[key]!;
  });
}

/** Whether a stored Path entry (maybe with `%USERPROFILE%`) is the directory of the config */
export function isSameWindowsPath(stored: string, desired: string, env: NodeJS.ProcessEnv = process.env): boolean {
  return isSamePathEntry(expandWindowsEnv(stored, env), expandWindowsEnv(desired, env));
}

/**
 * The entries of a Path value, written like the config when they are the same directory, so the plan doesn't see a
 * change in case, a trailing backslash or a `%USERPROFILE%` reference.
 */
export function windowsPathEntries(pathValue: string, desired: string[], env: NodeJS.ProcessEnv = process.env): string[] {
  return splitPathList(pathValue)
    .map((entry) => desired.find((d) => isSameWindowsPath(entry, d, env)) ?? entry);
}

/** The stored entries of a Path value that are the directory */
export function storedEntriesFor(pathValue: string, directory: string, env: NodeJS.ProcessEnv = process.env): string[] {
  return splitPathList(pathValue).filter((entry) => isSameWindowsPath(entry, directory, env));
}

/** A directory that can be one entry of Windows' Path: `;` separates entries */
export function isValidWindowsPathEntry(value: string): boolean {
  return !/[\0\n\r";]/.test(value);
}
