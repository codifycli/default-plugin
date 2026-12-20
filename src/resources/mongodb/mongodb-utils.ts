/** Every file Codify writes for MongoDB starts with this line, so destroy only removes Codify's own files */
export const CODIFY_MARKER = '# Added by Codify (mongodb resource)';

/** Release series Codify installs. 8.0 is the current long term release, 7.0 the one before it. */
export const MONGODB_VERSIONS = ['8.0', '7.0'] as const;
export type MongoDbVersion = (typeof MONGODB_VERSIONS)[number];
export const DEFAULT_MONGODB_VERSION: MongoDbVersion = '8.0';

export const DEFAULT_MONGODB_PORT = 27_017;

export const APT_SOURCES_PATH = '/etc/apt/sources.list.d/mongodb-org.sources';
export const RPM_REPO_PATH = '/etc/yum.repos.d/mongodb-org.repo';
export const LINUX_CONFIG_PATH = '/etc/mongod.conf';
export const LINUX_PACKAGE = 'mongodb-org';
export const LINUX_SERVER_PACKAGE = 'mongodb-org-server';
export const LINUX_SERVICE = 'mongod';

/** The packages Homebrew installs with mongodb-community: Codify removes them too when nothing else needs them */
export const BREW_DEPENDENCIES = ['mongosh', 'mongodb-database-tools'];

/** MongoDB's signing key for a release series. apt and rpm both read the armored .asc file. */
export function keyUrl(version: string): string {
  return `https://pgp.mongodb.com/server-${version}.asc`;
}

export function aptKeyPath(version: string): string {
  return `/etc/apt/keyrings/mongodb-server-${version}.asc`;
}

/** The formula of MongoDB's own Homebrew tap (homebrew-core dropped MongoDB when its license changed) */
export function brewFormula(version: string): string {
  return `mongodb-community@${version}`;
}

export const BREW_TAP = 'mongodb/brew';

export function brewTapFormula(version: string): string {
  return `${BREW_TAP}/${brewFormula(version)}`;
}

/** The MongoDB server formula in `brew list --formula -1`: mongodb-community@8.0, or mongodb-community installed by hand */
export function findBrewFormula(listOutput: string): string | undefined {
  return listOutput.split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => /^mongodb-community(@\d+\.\d+)?$/.test(line));
}

/** The release series (8.0) of a version string: 8.0.4, v8.0.4, "db version v8.0.4", 8.0.4-1 */
export function releaseSeries(text: string): string | undefined {
  const match = /(\d+)\.(\d+)\.\d+/.exec(text) ?? /@(\d+)\.(\d+)$/.exec(text);
  return match ? `${match[1]}.${match[2]}` : undefined;
}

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

export interface AptRepository {
  /** ubuntu or debian: MongoDB builds separate packages for each */
  distro: 'debian' | 'ubuntu';
  suite: string;
  component: 'main' | 'multiverse';
}

/** Releases MongoDB builds packages for, newest first. The first one is the fallback for newer releases. */
const UBUNTU_SUITES: Record<string, string[]> = { '7.0': ['jammy', 'focal'], '8.0': ['noble', 'jammy', 'focal'] };
const DEBIAN_SUITES: Record<string, string[]> = { '7.0': ['bookworm', 'bullseye'], '8.0': ['bookworm'] };

/**
 * The apt repositories to try, in order: the release's own codename first, then the newest release MongoDB builds
 * for. Ubuntu based systems (Linux Mint, Pop!_OS) use the Ubuntu release they are built on.
 */
export function aptRepositories(osRelease: OsRelease, version: string): AptRepository[] {
  const family = `${osRelease.ID ?? ''} ${osRelease.ID_LIKE ?? ''}`;
  const isUbuntu = Boolean(osRelease.UBUNTU_CODENAME) || /\bubuntu\b/.test(family);
  const distro = isUbuntu ? 'ubuntu' : 'debian';
  const component = isUbuntu ? 'multiverse' : 'main';
  const codename = isUbuntu
    ? osRelease.UBUNTU_CODENAME || osRelease.VERSION_CODENAME
    : osRelease.DEBIAN_CODENAME || osRelease.VERSION_CODENAME;

  const known = (isUbuntu ? UBUNTU_SUITES : DEBIAN_SUITES)[version] ?? [];
  const suites = [...new Set([codename, ...known].filter((s): s is string => Boolean(s) && /^[a-z]+$/.test(s!)))];
  return suites.map((suite) => ({ component, distro, suite }));
}

/** The package index of a suite. MongoDB creates a suite for a new release before it has the server in it. */
export function aptPackagesUrl(repository: AptRepository, version: string, architecture: string): string {
  return `https://repo.mongodb.org/apt/${repository.distro}/dists/${repository.suite}/mongodb-org/${version}/${repository.component}/binary-${architecture}/Packages`;
}

/** Whether an apt Packages index has a package (a "Package: <name>" line) */
export function indexHasPackage(index: string, name: string): boolean {
  return index.split(/\r?\n/).some((line) => line.trim() === `Package: ${name}`);
}

/** The deb822 source from MongoDB's install guide, signed by the release series' key */
export function aptSources(repository: AptRepository, version: string, architecture: string): string {
  return `${CODIFY_MARKER}
Types: deb
URIs: https://repo.mongodb.org/apt/${repository.distro}
Suites: ${repository.suite}/mongodb-org/${version}
Components: ${repository.component}
Architectures: ${architecture}
Signed-By: ${aptKeyPath(version)}
`;
}

/**
 * The RHEL release whose packages to use, in order. Rocky, AlmaLinux and CentOS Stream use their own major version.
 * MongoDB doesn't build for Fedora: the RHEL 9 packages are the ones that install there.
 */
export function rpmReleases(osRelease: OsRelease): string[] {
  const major = Number.parseInt(osRelease.VERSION_ID ?? '', 10);
  if (osRelease.ID === 'fedora' || Number.isNaN(major)) {
    return ['9'];
  }

  return [...new Set([String(major), '9'])];
}

export function rpmRepodataUrl(release: string, version: string, architecture: string): string {
  return `https://repo.mongodb.org/yum/redhat/${release}/mongodb-org/${version}/${architecture}/repodata/repomd.xml`;
}

export function rpmRepoFile(release: string, version: string): string {
  return `${CODIFY_MARKER}
[mongodb-org-${version}]
name=MongoDB Repository
baseurl=https://repo.mongodb.org/yum/redhat/${release}/mongodb-org/${version}/$basearch/
gpgcheck=1
enabled=1
gpgkey=${keyUrl(version)}
`;
}

/** The port in mongod.conf (net.port), or undefined when the file doesn't set one (mongod then uses 27017) */
export function readConfigPort(config: string): number | undefined {
  const lines = config.split(/\r?\n/);
  const start = lines.findIndex((line) => /^net:\s*(#.*)?$/.test(line));
  if (start === -1) {
    return undefined;
  }

  for (const line of lines.slice(start + 1)) {
    if (/^\S/.test(line)) {
      break;
    }

    const match = /^\s+port:\s*(\d+)\s*(#.*)?$/.exec(line);
    if (match) {
      return Number(match[1]);
    }
  }

  return undefined;
}

/**
 * Sets net.port in mongod.conf, keeping the rest of the file as it is. Adds the line under `net:` (with the indent the
 * section uses) when there isn't one, and the section itself when the file has none.
 */
export function setConfigPort(config: string, port: number): string {
  const lines = config.split('\n');
  const start = lines.findIndex((line) => /^net:\s*(#.*)?$/.test(line.replace(/\r$/, '')));
  if (start === -1) {
    const trimmed = config.replace(/\n*$/, '');
    return `${trimmed}${trimmed ? '\n\n' : ''}net:\n  port: ${port}\n`;
  }

  let indent = '  ';
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i].replace(/\r$/, '');
    if (/^\S/.test(line)) {
      break;
    }

    const match = /^(\s+)port:\s*\d+/.exec(line);
    if (match) {
      lines[i] = `${match[1]}port: ${port}`;
      return lines.join('\n');
    }

    const indented = /^(\s+)\S/.exec(line);
    if (indented) {
      indent = indented[1];
    }
  }

  lines.splice(start + 1, 0, `${indent}port: ${port}`);
  return lines.join('\n');
}
