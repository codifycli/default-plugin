/** The nix command of the default profile, so it works before the shell startup files load Nix */
export const NIX_BIN = '/nix/var/nix/profiles/default/bin/nix';

/** The uninstaller the Determinate Nix Installer leaves behind */
export const NIX_INSTALLER_BIN = '/nix/nix-installer';

export interface ProfileElement {
  /** The element's name in `nix profile list` (what `nix profile remove` takes) */
  name: string;
  /** The package written the way a config writes it: `ripgrep` for nixpkgs, else `<flake>#<attribute>` */
  id: string;
}

/**
 * Turns a package from the config into a flake reference for `nix profile install`. A bare name (`ripgrep`,
 * `python3Packages.black`) is a package from nixpkgs.
 */
export function toInstallable(pkg: string): string {
  const trimmed = pkg.trim();
  return trimmed.includes('#') ? trimmed : `nixpkgs#${trimmed}`;
}

/** The package with the nixpkgs prefix taken away, so `ripgrep` and `nixpkgs#ripgrep` compare equal */
export function normalizePackage(pkg: string): string {
  const installable = toInstallable(pkg);
  const [flake, attribute] = splitInstallable(installable);
  const cleanFlake = flake.replace(/^flake:/, '');
  return cleanFlake === 'nixpkgs' ? attribute : `${cleanFlake}#${attribute}`;
}

function splitInstallable(installable: string): [string, string] {
  const index = installable.indexOf('#');
  return [installable.slice(0, index), installable.slice(index + 1)];
}

/** `legacyPackages.x86_64-linux.ripgrep` => `ripgrep`, `packages.aarch64-darwin.default` => `default` */
export function stripSystem(attrPath: string): string {
  return attrPath.replace(/^(?:legacyPackages|packages)\.[^.]+\./, '');
}

/**
 * Reads `nix profile list --json`. Nix 2.20 and newer list the elements by name (version 3), older versions as an
 * array, where the store path is what `nix profile remove` takes.
 */
export function parseProfileList(json: string): ProfileElement[] {
  const trimmed = json.trim();
  if (!trimmed) {
    return [];
  }

  // Nix can print warnings before the JSON
  const start = trimmed.indexOf('{');
  const parsed = JSON.parse(start > 0 ? trimmed.slice(start) : trimmed) as { elements?: unknown };
  const { elements } = parsed;

  const toElement = (name: string, value: any): ProfileElement | null => {
    const url: string | undefined = value?.originalUrl ?? value?.originalUri ?? value?.url;
    const attrPath: string | undefined = value?.attrPath;
    if (!url || !attrPath) {
      return null; // a store path installed without a flake: there is no package name to compare with
    }

    return { name, id: normalizePackage(`${url}#${stripSystem(attrPath)}`) };
  };

  if (Array.isArray(elements)) {
    return elements
      .map((value: any) => toElement(value?.storePaths?.[0] ?? '', value))
      .filter((e): e is ProfileElement => e !== null && e.name !== '');
  }

  if (elements && typeof elements === 'object') {
    return Object.entries(elements as Record<string, unknown>)
      .map(([name, value]) => toElement(name, value))
      .filter((e): e is ProfileElement => e !== null);
  }

  return [];
}

/** The arguments of `nix-installer install`: Linux without systemd (containers, WSL without it) runs no daemon */
export function installArgs(isLinux: boolean, hasSystemd: boolean): string[] {
  return isLinux && !hasSystemd
    ? ['install', 'linux', '--init', 'none', '--no-confirm']
    : ['install', '--no-confirm'];
}
