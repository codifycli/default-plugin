import { shellArg } from '../../utils/shell-escape.js';

/**
 * Tailscale's standalone macOS app (the variant Tailscale recommends) comes from its package server as a .pkg or a .zip
 * of the same app. Codify uses the zip: the .pkg's install scripts open the app and wait for it.
 */
export const STABLE_TRACK_URL = 'https://pkgs.tailscale.com/stable/';
export const MAC_APP_PATH = '/Applications/Tailscale.app';
/** The CLI ships inside the app. TAILSCALE_BE_CLI=1 makes it act as the CLI instead of opening the app. */
export const MAC_CLI_PATH = `${MAC_APP_PATH}/Contents/MacOS/Tailscale`;
export const MAC_CLI_ENV = { TAILSCALE_BE_CLI: '1' };

/** Tailscale's install script handles apt, dnf and yum. These are the repository files it adds. */
export const LINUX_REPOSITORY_FILES = [
  '/etc/apt/sources.list.d/tailscale.list',
  '/usr/share/keyrings/tailscale-archive-keyring.gpg',
  '/etc/yum.repos.d/tailscale.repo',
];

/** A DNS label, or empty for the computer's own name */
/** The URL of the newest macOS zip listed on the stable track's page (Tailscale-1.106.5-macos.zip) */
export function macZipUrl(listingHtml: string): string | undefined {
  const versions = [...listingHtml.matchAll(/Tailscale-(\d+(?:\.\d+)+)-macos\.zip/g)].map((m) => m[1]);
  const newest = versions.sort(compareVersions).at(-1);
  return newest ? `${STABLE_TRACK_URL}Tailscale-${newest}-macos.zip` : undefined;
}

function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference !== 0) {
      return difference;
    }
  }

  return 0;
}

export const HOSTNAME_REGEX = /^(?:[\dA-Za-z][\dA-Za-z-]{0,62})?$/;

export interface TailscaleSettings {
  acceptRoutes?: boolean;
  hostname?: string;
  operator?: boolean;
  ssh?: boolean;
}

/** The JSON object in a command's output: the shell RC or the CLI can print lines before or after it */
export function parseJsonObject(output: string): Record<string, unknown> | null {
  const start = output.indexOf('{');
  const end = output.lastIndexOf('}');
  if (start === -1 || end <= start) {
    return null;
  }

  try {
    const parsed = JSON.parse(output.slice(start, end + 1));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as Record<string, unknown> : null;
  } catch {
    return null;
  }
}

/**
 * Reads the settings Codify manages from `tailscale debug prefs`. An empty Hostname means Tailscale uses the
 * computer's own name.
 */
export function parsePrefs(output: string, username: string): TailscaleSettings | null {
  const prefs = parseJsonObject(output);
  if (!prefs) {
    return null;
  }

  return {
    hostname: typeof prefs.Hostname === 'string' ? prefs.Hostname : '',
    acceptRoutes: Boolean(prefs.RouteAll),
    ssh: Boolean(prefs.RunSSH),
    operator: prefs.OperatorUser === username,
  };
}

/** BackendState from `tailscale status --json`: Running when signed in and connected, NeedsLogin, Stopped... */
export function parseBackendState(output: string): string | undefined {
  const status = parseJsonObject(output);
  return typeof status?.BackendState === 'string' ? status.BackendState : undefined;
}

/** The `tailscale set` flags for the settings that are given. An empty list when there is nothing to set. */
export function setFlags(settings: TailscaleSettings, username: string): string[] {
  const flags: string[] = [];
  if (settings.hostname !== undefined) {
    // An empty hostname goes back to the computer's own name
    flags.push(`--hostname=${shellArg(settings.hostname)}`);
  }

  if (settings.acceptRoutes !== undefined) {
    flags.push(`--accept-routes=${settings.acceptRoutes}`);
  }

  if (settings.ssh !== undefined) {
    flags.push(`--ssh=${settings.ssh}`);
  }

  if (settings.operator !== undefined) {
    flags.push(`--operator=${settings.operator ? shellArg(username) : "''"}`);
  }

  return flags;
}

/** Settings that only the Linux daemon supports. The macOS app can't run a Tailscale SSH server or have an operator. */
export function linuxOnlySettings(settings: TailscaleSettings): string[] {
  return (['ssh', 'operator'] as const).filter((key) => settings[key]);
}
