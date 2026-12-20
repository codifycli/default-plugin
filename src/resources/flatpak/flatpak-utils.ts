import { shellArg, shellArgs } from '../../utils/shell-escape.js';

export const FLATHUB_NAME = 'flathub';
export const FLATHUB_URL = 'https://dl.flathub.org/repo/flathub.flatpakrepo';

/** An app to install: its application id, or the id and the remote it comes from. */
export type FlatpakApp = string | { id: string; remote?: string };

export interface FlatpakRemote {
  name: string;
  url: string;
}

export function appId(app: FlatpakApp): string {
  return typeof app === 'string' ? app : app.id;
}

export function appRemote(app: FlatpakApp): string {
  return (typeof app === 'string' ? undefined : app.remote) || FLATHUB_NAME;
}

/** `--user` or `--system`: flatpak keeps the two installations apart, and each command only sees the one it's given. */
export function scopeFlag(user: boolean | undefined): string {
  return user ? '--user' : '--system';
}

/**
 * Parses `flatpak <list|remotes> --columns=a,b` when stdout isn't a terminal: no header, one row per line, columns
 * separated by tabs. Rows with fewer columns than asked for are dropped.
 */
export function parseColumns(output: string, columns: number): string[][] {
  return output.split('\n')
    .map((line) => line.split('\t').map((c) => c.trim()))
    .filter((cells) => cells.length >= columns && cells.slice(0, columns).every(Boolean));
}

/** One `flatpak install` per remote (a single command installs from one remote), in the order they were listed. */
export function installCommands(apps: FlatpakApp[], user: boolean | undefined): string[] {
  const byRemote = new Map<string, string[]>();
  for (const app of apps) {
    const remote = appRemote(app);
    byRemote.set(remote, [...(byRemote.get(remote) ?? []), appId(app)]);
  }

  return [...byRemote.entries()].map(([remote, ids]) =>
    `flatpak install ${scopeFlag(user)} --noninteractive -y ${shellArg(remote)} ${shellArgs(ids)}`
  );
}

export function uninstallCommand(ids: string[], user: boolean | undefined): string {
  return `flatpak uninstall ${scopeFlag(user)} --noninteractive -y ${shellArgs(ids)}`;
}

export function addRemoteCommand(remote: FlatpakRemote, user: boolean | undefined): string {
  return `flatpak remote-add ${scopeFlag(user)} --if-not-exists ${shellArg(remote.name)} ${shellArg(remote.url)}`;
}

export function deleteRemoteCommand(name: string, user: boolean | undefined): string {
  return `flatpak remote-delete ${scopeFlag(user)} ${shellArg(name)}`;
}
