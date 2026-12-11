import path from 'node:path';

/** Folders of a .deb that are unpacked on Arch. /etc only holds the vendor's apt and cron setup, which Arch can't use. */
const UNPACKED_ROOTS = ['opt', 'usr'];

/** An entry name of a .deb's data archive without its `./` prefix (`./opt/google/chrome/chrome` -> `opt/google/chrome/chrome`) */
export function normalizeEntry(entry: string): string {
  return entry.trim().replace(/^\.?\/+/, '');
}

/**
 * The entries of a .deb's data archive (as `bsdtar -tf` lists them) to unpack on Arch: files and links under /opt
 * and /usr. Folders are left out: bsdtar creates the ones a file needs, and listing them would also reset the owner
 * and permissions of system folders such as /usr/bin. Names are returned exactly as listed, so bsdtar finds them.
 */
export function debEntriesToUnpack(entries: string[]): string[] {
  return entries
    .map((e) => e.replace(/\r$/, ''))
    .filter((e) => e.trim() !== '' && !e.endsWith('/'))
    .filter((e) => UNPACKED_ROOTS.includes(normalizeEntry(e).split('/')[0]));
}

/** Absolute paths of unpacked entries */
export function installedPaths(entries: string[]): string[] {
  return entries.map((e) => `/${normalizeEntry(e)}`);
}

export interface IconLink {
  /** The vendor's logo inside the app's folder (ex: /opt/google/chrome/product_logo_256.png) */
  source: string;
  /** Where desktops look for it (ex: /usr/share/icons/hicolor/256x256/apps/google-chrome.png) */
  target: string;
}

/**
 * The app icons to link into the hicolor theme, as the vendor's install script does with xdg-icon-resource. Chromium
 * based browsers ship them as `product_logo_<size>.png` in their folder, and their .desktop file names the icon
 * (`Icon=google-chrome`).
 */
export function iconLinks(paths: string[], installDir: string, iconName: string): IconLink[] {
  const dir = installDir.replace(/\/+$/, '');
  return paths
    .filter((p) => path.posix.dirname(p) === dir)
    .map((p) => ({ match: path.posix.basename(p).match(/^product_logo_(\d+)\.png$/), source: p }))
    .filter((p): p is { match: RegExpMatchArray; source: string } => p.match !== null)
    .map(({ match, source }) => ({
      source,
      target: `/usr/share/icons/hicolor/${match[1]}x${match[1]}/apps/${iconName}.png`,
    }));
}

/**
 * The folders to remove when the browser is removed: its own folder, then each parent under /opt that it leaves
 * empty (/opt/google/chrome, then /opt/google). Only `rmdir`ed, so a parent shared with another app stays.
 */
export function emptyParentsToRemove(installDir: string): string[] {
  const parents: string[] = [];
  for (let dir = path.posix.dirname(installDir); dir.startsWith('/opt/') && dir !== '/opt'; dir = path.posix.dirname(dir)) {
    parents.push(dir);
  }

  return parents;
}
