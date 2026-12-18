/** Every file Codify writes for the Azure CLI starts with this line, so destroy only removes Codify's own files */
export const CODIFY_MARKER = '# Added by Codify (azure-cli resource)';

export const APT_REPO_URL = 'https://packages.microsoft.com/repos/azure-cli/';
export const APT_KEY_URL = 'https://packages.microsoft.com/keys/microsoft.asc';
/** Its own name, so it never replaces the microsoft.gpg key other Microsoft repositories (VS Code, .NET) use */
export const APT_KEY_PATH = '/etc/apt/keyrings/microsoft-azure-cli.asc';
export const APT_SOURCES_PATH = '/etc/apt/sources.list.d/azure-cli.sources';
export const RPM_REPO_PATH = '/etc/yum.repos.d/azure-cli.repo';

/** Turns off the survey and upgrade messages, so no command stops to print something nobody asked for */
export const AZ_ENV = { AZURE_CORE_SURVEY_MESSAGE: 'false', AZURE_CORE_CHECK_UPGRADE_FREQUENCY: '0' };

export type OsRelease = Record<string, string>;

/** /etc/os-release: KEY=value lines, values optionally quoted */
export function parseOsRelease(contents: string): OsRelease {
  const result: OsRelease = {};
  for (const line of contents.split('\n')) {
    const match = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (match) {
      result[match[1]] = match[2].trim().replace(/^(["'])(.*)\1$/, '$2');
    }
  }

  return result;
}

/**
 * The suite of Microsoft's azure-cli apt repository: the release's codename (noble, bookworm). Ubuntu based systems
 * (Linux Mint, Pop!_OS) have their own codename, so the Ubuntu release they are built on comes first.
 */
export function aptSuite(osRelease: OsRelease): string | undefined {
  const codename = osRelease.UBUNTU_CODENAME || osRelease.DEBIAN_CODENAME || osRelease.VERSION_CODENAME;
  return codename && /^[a-z]+$/.test(codename) ? codename : undefined;
}

/** The newest release Microsoft builds for, used when this system's codename isn't in the repository yet */
export function fallbackAptSuite(osRelease: OsRelease): string {
  const family = `${osRelease.ID ?? ''} ${osRelease.ID_LIKE ?? ''}`;
  return /\bubuntu\b/.test(family) ? 'noble' : 'bookworm';
}

/** The deb822 source Microsoft's install guide writes, signed by Codify's copy of Microsoft's key */
export function aptSources(suite: string, architecture: string): string {
  return `${CODIFY_MARKER}
Types: deb
URIs: ${APT_REPO_URL}
Suites: ${suite}
Components: main
Architectures: ${architecture}
Signed-By: ${APT_KEY_PATH}
`;
}

export interface RpmRepository {
  baseurl: string;
  gpgkey: string;
}

/**
 * Microsoft's repository for RHEL and its rebuilds (Rocky, AlmaLinux, CentOS Stream), by major version. Fedora isn't
 * supported by Microsoft: the RHEL 9 packages are the ones that install there.
 */
export function rpmRepository(osRelease: OsRelease): RpmRepository {
  const major = Number.parseInt(osRelease.VERSION_ID ?? '', 10);
  const isFedora = osRelease.ID === 'fedora';

  if (!isFedora && major >= 10) {
    return { baseurl: 'https://packages.microsoft.com/rhel/10/prod/', gpgkey: 'https://packages.microsoft.com/keys/microsoft-2025.asc' };
  }

  if (!isFedora && major === 8) {
    return { baseurl: 'https://packages.microsoft.com/rhel/8/prod/', gpgkey: APT_KEY_URL };
  }

  return { baseurl: 'https://packages.microsoft.com/rhel/9.0/prod/', gpgkey: APT_KEY_URL };
}

export function rpmRepoFile(repository: RpmRepository): string {
  return `${CODIFY_MARKER}
[azure-cli]
name=Azure CLI
baseurl=${repository.baseurl}
enabled=1
gpgcheck=1
gpgkey=${repository.gpgkey}
`;
}

/** The JSON array or object in a command's output (the shell RC can print lines around it) */
function parseJson(output: string, open: '[' | '{'): unknown {
  const close = open === '[' ? ']' : '}';
  const start = output.indexOf(open);
  const end = output.lastIndexOf(close);
  if (start === -1 || end <= start) {
    return undefined;
  }

  try {
    return JSON.parse(output.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

/** Extension names from `az extension list -o json` */
export function parseExtensionNames(output: string): string[] {
  const parsed = parseJson(output, '[');
  if (!Array.isArray(parsed)) {
    return [];
  }

  return parsed
    .map((item) => item?.name)
    .filter((name): name is string => typeof name === 'string' && name.length > 0)
    .sort();
}

export interface AzureAccount {
  id: string;
  name: string;
}

/** The default subscription from `az account show -o json` */
export function parseAccount(output: string): AzureAccount | undefined {
  const parsed = parseJson(output, '{') as Record<string, unknown> | undefined;
  if (!parsed || typeof parsed.id !== 'string') {
    return undefined;
  }

  return { id: parsed.id, name: typeof parsed.name === 'string' ? parsed.name : '' };
}

/** A subscription can be given by its id (a GUID, any case) or its name */
export function isSameSubscription(desired: string, account: AzureAccount): boolean {
  return desired.toLowerCase() === account.id.toLowerCase() || desired === account.name;
}

/**
 * `az login` opens a browser. A Linux machine without a desktop (a server, a VM over SSH) has none, so the device
 * code flow prints a code to enter at microsoft.com/devicelogin from any other device instead.
 */
export function loginCommand(isLinux: boolean, env: NodeJS.ProcessEnv = process.env): string {
  const hasDisplay = Boolean(env.DISPLAY || env.WAYLAND_DISPLAY);
  return isLinux && !hasDisplay ? 'az login --use-device-code' : 'az login';
}

/** Extension names are lowercase words with dashes, e.g. azure-devops, containerapp, k8s-extension */
export const EXTENSION_NAME_REGEX = /^[\da-z][\da-z-]*$/;

export type AzInstallKind = 'homebrew' | 'homebrew-cask' | 'package-manager' | 'other';

/** How the az on PATH was installed, from its real path, so destroy only removes what a package manager put there */
export function azInstallKind(realPath: string): AzInstallKind {
  if (realPath.includes('/Cellar/azure-cli/')) {
    return 'homebrew';
  }

  // Homebrew moved azure-cli from a formula to a cask, so `brew install azure-cli` installs the cask now
  if (realPath.includes('/Caskroom/azure-cli/')) {
    return 'homebrew-cask';
  }

  // apt, dnf and pacman put a launcher script in /usr/bin
  if (realPath === '/usr/bin/az') {
    return 'package-manager';
  }

  return 'other';
}
