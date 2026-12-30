import path from 'node:path';

/** Obsidian's list of vaults, ~/Library/Application Support/obsidian/obsidian.json on macOS */
export function obsidianConfigFile(platform: NodeJS.Platform, home: string, xdgConfigHome?: string): string {
  if (platform === 'darwin') {
    return path.join(home, 'Library', 'Application Support', 'obsidian', 'obsidian.json');
  }

  return path.join(xdgConfigHome || path.join(home, '.config'), 'obsidian', 'obsidian.json');
}

interface VaultEntry {
  open?: boolean;
  path?: unknown;
  ts?: number;
}

export interface ObsidianJson {
  [key: string]: unknown;
  vaults?: Record<string, VaultEntry>;
}

/** The contents of obsidian.json, or an empty object when it is missing or not JSON */
export function parseObsidianJson(contents: string | undefined): ObsidianJson {
  if (!contents) {
    return {};
  }

  try {
    const parsed = JSON.parse(contents) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as ObsidianJson : {};
  } catch {
    return {};
  }
}

/** The folders Obsidian knows as vaults */
export function registeredVaults(json: ObsidianJson): string[] {
  return Object.values(json.vaults ?? {})
    .map((v) => v?.path)
    .filter((p): p is string => typeof p === 'string' && p.length > 0);
}

const samePath = (a: string, b: string) => path.resolve(a) === path.resolve(b);

/**
 * Adds a folder to the vault list. Obsidian opens the vault marked open when it starts, so a new vault is marked open
 * only when no other one is.
 */
export function addVault(json: ObsidianJson, folder: string, id: string, now: number): ObsidianJson {
  const vaults = { ...json.vaults };
  if (Object.values(vaults).some((v) => typeof v?.path === 'string' && samePath(v.path, folder))) {
    return json;
  }

  const anyOpen = Object.values(vaults).some((v) => v?.open);
  vaults[id] = anyOpen ? { path: folder, ts: now } : { open: true, path: folder, ts: now };
  return { ...json, vaults };
}

/** Takes a folder off the vault list. The folder and the notes in it stay. */
export function removeVault(json: ObsidianJson, folder: string): ObsidianJson {
  const vaults = Object.fromEntries(Object.entries(json.vaults ?? {})
    .filter(([, v]) => !(typeof v?.path === 'string' && samePath(v.path, folder))));
  return { ...json, vaults };
}

interface GithubRelease {
  assets?: Array<{ browser_download_url?: unknown; name?: unknown }>;
}

/** The .deb of Obsidian's newest release on GitHub (obsidianmd/obsidian-releases): obsidian_1.12.7_amd64.deb */
export function obsidianDebUrl(release: unknown): string {
  const asset = ((release ?? {}) as GithubRelease).assets
    ?.find((a) => typeof a.name === 'string' && /^obsidian_[\d.]+_amd64\.deb$/.test(a.name));
  const url = asset?.browser_download_url;
  if (typeof url !== 'string' || !url.startsWith('https://github.com/obsidianmd/obsidian-releases/releases/download/')) {
    throw new Error('Obsidian\'s newest release on GitHub has no .deb package for x86_64. Try again in a little while.');
  }

  return url;
}
