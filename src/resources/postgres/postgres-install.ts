import { FileUtils, PackageManager, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { ServiceRef, hasSystemd, isAutoStartEnabled, setAutoStart } from '../../utils/services.js';

/** Installed when `version` isn't set. The newest major takes a few months to get extensions like pgvector. */
export const DEFAULT_POSTGRES_VERSION = '18';

/** How PostgreSQL is packaged: Homebrew's postgresql@N, PGDG's apt packages, PGDG's rpm packages, Arch's postgresql */
export type PostgresLayout = 'arch' | 'brew' | 'debian' | 'rpm';

/** Arch's data directory: the one its postgresql.service starts */
export const ARCH_DATA_DIR = '/var/lib/postgres/data';

export interface PostgresPaths {
  bin: string;
  data: string;
  service: ServiceRef;
  socketDir: string;
}

export function postgresLayout(): PostgresLayout {
  if (Utils.isMacOS()) {
    return 'brew';
  }

  if (Utils.isDebianBased()) {
    return 'debian';
  }

  if (Utils.isRedhatBased()) {
    return 'rpm';
  }

  if (Utils.isArchBased()) {
    return 'arch';
  }

  throw new Error('PostgreSQL can be installed on macOS, Debian based (Debian, Ubuntu, Mint), Red Hat based (Fedora, RHEL, Rocky, Alma) and Arch based (Arch, Manjaro, EndeavourOS) systems.');
}

export function postgresPaths(layout: PostgresLayout, major: string, brewPrefix = ''): PostgresPaths {
  switch (layout) {
    case 'brew': {
      return {
        bin: path.join(brewPrefix, 'opt', `postgresql@${major}`, 'bin'),
        data: path.join(brewPrefix, 'var', `postgresql@${major}`),
        service: { brew: `postgresql@${major}` },
        socketDir: '/tmp',
      };
    }

    case 'debian': {
      return {
        bin: `/usr/lib/postgresql/${major}/bin`,
        data: `/var/lib/postgresql/${major}/main`,
        service: { systemd: `postgresql@${major}-main` },
        socketDir: '/var/run/postgresql',
      };
    }

    // Arch packages one major at a time, in the standard paths
    case 'arch': {
      return {
        bin: '/usr/bin',
        data: ARCH_DATA_DIR,
        service: { systemd: 'postgresql' },
        socketDir: '/run/postgresql',
      };
    }

    case 'rpm': {
      return {
        bin: `/usr/pgsql-${major}/bin`,
        data: `/var/lib/pgsql/${major}/data`,
        service: { systemd: `postgresql-${major}` },
        socketDir: '/run/postgresql',
      };
    }
  }
}

/**
 * The major of Arch's postgresql package from `pacman -Q postgresql` ("postgresql 18.1-1") or the Version line of
 * `pacman -Si postgresql` ("Version         : 18.1-1")
 */
export function parsePacmanPostgresMajor(output: string): string | undefined {
  return /(?:^postgresql\s+|^Version\s*:\s*)(?:\d+:)?(\d+)\./m.exec(output)?.[1];
}

/** The majors in `brew list --formula -1` (postgresql@16, postgresql@17), newest first */
export function parseBrewMajors(output: string): string[] {
  return sortMajors(output.split(/\r?\n/)
    .map((line) => /^postgresql@(\d+)$/.exec(line.trim())?.[1])
    .filter((major): major is string => Boolean(major)));
}

/** The majors of directories named like `pgsql-17` (rpm) or `17` (Debian), newest first */
export function parseMajorDirectories(names: string[], pattern: RegExp): string[] {
  return sortMajors(names
    .map((name) => pattern.exec(name)?.[1])
    .filter((major): major is string => Boolean(major)));
}

function sortMajors(majors: string[]): string[] {
  return [...new Set(majors)].sort((a, b) => Number(b) - Number(a));
}

/** The version Codify manages: the one in the config if it's installed, else the newest installed */
export function pickMajor(installed: string[], desired?: string): string | undefined {
  if (desired && installed.includes(desired)) {
    return desired;
  }

  return installed[0];
}

let cachedBrewPrefix: string | undefined;

export async function brewPrefix(): Promise<string> {
  if (!cachedBrewPrefix) {
    const { data } = await getPty().spawn('brew --prefix', { interactive: true });
    cachedBrewPrefix = data.trim().split(/\r?\n/).at(-1)!.trim();
  }

  return cachedBrewPrefix;
}

export async function pathsFor(major: string): Promise<PostgresPaths> {
  const layout = postgresLayout();
  return postgresPaths(layout, major, layout === 'brew' ? await brewPrefix() : '');
}

/** The installed server majors (with the server binary, not only the client), newest first */
export async function installedMajors(): Promise<string[]> {
  const layout = postgresLayout();

  if (layout === 'brew') {
    const { status, data } = await getPty().spawnSafe('brew list --formula -1', {
      env: { HOMEBREW_NO_AUTO_UPDATE: 1 },
      interactive: true,
    });
    return status === SpawnStatus.SUCCESS ? parseBrewMajors(data) : [];
  }

  if (layout === 'arch') {
    const { status, data } = await getPty().spawnSafe('pacman -Q postgresql');
    const major = status === SpawnStatus.SUCCESS ? parsePacmanPostgresMajor(data) : undefined;
    return major && (await FileUtils.fileExists('/usr/bin/postgres')) ? [major] : [];
  }

  const [root, pattern] = layout === 'debian'
    ? ['/usr/lib/postgresql', /^(\d+)$/]
    : ['/usr', /^pgsql-(\d+)$/];

  const names = await fs.readdir(root).catch(() => [] as string[]);
  const majors = parseMajorDirectories(names, pattern);
  const withServer = await Promise.all(majors.map(async (major) =>
    FileUtils.fileExists(path.join(postgresPaths(layout, major).bin, 'postgres'))));

  return majors.filter((_, idx) => withServer[idx]);
}

/** Installs the server, creates its data directory and starts it (at login / boot when `autoStart`) */
export async function installPostgres(major: string, autoStart: boolean): Promise<void> {
  const layout = postgresLayout();
  const paths = await pathsFor(major);

  switch (layout) {
    case 'brew': {
      // The formula's post-install runs initdb, with the current user as the superuser
      await Utils.installViaPkgMgr(`postgresql@${major}`, undefined, PackageManager.BREW);
      break;
    }

    case 'debian': {
      await addAptRepository();
      // Creates the cluster <major>/main and starts it
      await Utils.installViaPkgMgr(`postgresql-${major}`, undefined, PackageManager.APT);
      break;
    }

    case 'rpm': {
      await addRpmRepository();
      await Utils.installViaPkgMgr(`postgresql${major}-server`, undefined, PackageManager.DNF);
      await Utils.installViaPkgMgr(`postgresql${major}-contrib`, undefined, PackageManager.DNF);

      const $ = getPty();
      const initialized = await $.spawnSafe(`test -f ${paths.data}/PG_VERSION`, { requiresRoot: true });
      if (initialized.status !== SpawnStatus.SUCCESS) {
        await $.spawn(`${paths.bin}/postgresql-${major}-setup initdb`, { requiresRoot: true });
      }

      break;
    }

    case 'arch': {
      await installArchPostgres(major);
      break;
    }
  }

  // brew links postgresql@N only on request (keg-only) and PGDG's rpm packages don't put it in /usr/bin. Debian has
  // wrappers in /usr/bin that pick the cluster, and Arch installs into /usr/bin.
  if (layout === 'brew' || layout === 'rpm') {
    await FileUtils.addPathToShellRc(paths.bin, false);
  }

  await setPostgresAutoStart(major, autoStart);
}

export async function uninstallPostgres(major: string): Promise<void> {
  const layout = postgresLayout();
  const paths = await pathsFor(major);
  const $ = getPty();

  await setPostgresAutoStart(major, false);

  switch (layout) {
    case 'brew': {
      await Utils.uninstallViaPkgMgr(`postgresql@${major}`, undefined, PackageManager.BREW);
      await fs.rm(paths.data, { force: true, recursive: true });
      break;
    }

    case 'debian': {
      await $.spawnSafe(`pg_dropcluster --stop ${major} main`, { requiresRoot: true });
      await Utils.uninstallViaPkgMgr(`postgresql-${major}`, undefined, PackageManager.APT);
      await Utils.uninstallViaPkgMgr(`postgresql-client-${major}`, undefined, PackageManager.APT);
      await $.spawnSafe(`rm -rf /var/lib/postgresql/${major}`, { requiresRoot: true });
      break;
    }

    case 'arch': {
      await Utils.uninstallViaPkgMgr('postgresql', undefined, PackageManager.PACMAN);
      await $.spawnSafe(`rm -rf ${ARCH_DATA_DIR}`, { requiresRoot: true });
      break;
    }

    case 'rpm': {
      for (const pkg of ['contrib', 'server', '']) {
        // eslint-disable-next-line no-await-in-loop
        await Utils.uninstallViaPkgMgr(`postgresql${major}${pkg ? `-${pkg}` : ''}`, undefined, PackageManager.DNF);
      }

      await $.spawnSafe(`rm -rf /var/lib/pgsql/${major}`, { requiresRoot: true });
      break;
    }
  }

  Utils.log(`Deleted the PostgreSQL ${major} data directory ${paths.data}.`);

  if (layout === 'brew' || layout === 'rpm') {
    await FileUtils.removeLineFromShellRc(`export PATH="${paths.bin}:$PATH"`);
  }

  if ((layout === 'debian' || layout === 'rpm') && (await installedMajors()).length === 0) {
    await removeRepository(layout);
  }
}

/**
 * Arch has one PostgreSQL, the current major: an older one can't be installed from its repositories. The package
 * doesn't create the data directory, so initdb runs as the postgres user, like Arch's wiki says.
 */
async function installArchPostgres(major: string): Promise<void> {
  const $ = getPty();
  const { status, data } = await $.spawnSafe('pacman -Si postgresql');
  const available = status === SpawnStatus.SUCCESS ? parsePacmanPostgresMajor(data) : undefined;
  if (available && available !== major) {
    throw new Error(`Arch packages PostgreSQL ${available} only, and the config asks for ${major}. Set version to "${available}" (older majors are only in the AUR).`);
  }

  await Utils.installViaPkgMgr('postgresql', undefined, PackageManager.PACMAN);

  const initialized = await $.spawnSafe(`test -f ${ARCH_DATA_DIR}/PG_VERSION`, { requiresRoot: true });
  if (initialized.status !== SpawnStatus.SUCCESS) {
    Utils.log(`Creating the PostgreSQL data directory ${ARCH_DATA_DIR} (initdb).`);
    await $.spawn(`runuser -u postgres -- initdb --locale=C.UTF-8 --encoding=UTF8 -D ${ARCH_DATA_DIR}`, { requiresRoot: true });
  }
}

/** Debian keeps clusters with `auto` in start.conf running (its generator starts them even when the unit is disabled) */
function debianStartConf(major: string): string {
  return `/etc/postgresql/${major}/main/start.conf`;
}

export async function isPostgresAutoStart(major: string): Promise<boolean> {
  const layout = postgresLayout();
  if (layout === 'debian') {
    const contents = await fs.readFile(debianStartConf(major), 'utf8').catch(() => '');
    return contents.split('\n').some((line) => line.trim() === 'auto');
  }

  return isAutoStartEnabled((await pathsFor(major)).service);
}

export async function setPostgresAutoStart(major: string, enabled: boolean): Promise<void> {
  const paths = await pathsFor(major);

  if (postgresLayout() === 'debian') {
    const $ = getPty();
    const startConf = debianStartConf(major);
    if (!(await FileUtils.fileExists(startConf))) {
      return;
    }

    await $.spawn(`echo ${enabled ? 'auto' : 'manual'} | tee ${startConf} > /dev/null`, { requiresRoot: true });
    if (await hasSystemd()) {
      await $.spawnSafe('systemctl daemon-reload', { requiresRoot: true });
      await $.spawnSafe(`systemctl ${enabled ? 'start' : 'stop'} ${paths.service.systemd}`, { requiresRoot: true });
    }

    return;
  }

  await setAutoStart(paths.service, enabled);
}

/** The PGDG apt repository (apt.postgresql.org), which has every supported major for every Debian and Ubuntu release */
async function addAptRepository(): Promise<void> {
  const $ = getPty();
  const { status } = await $.spawnSafe('ls /etc/apt/sources.list.d/pgdg.sources /etc/apt/sources.list.d/pgdg.list');
  if (status === SpawnStatus.SUCCESS) {
    return;
  }

  await Utils.installViaPkgMgr('postgresql-common', undefined, PackageManager.APT);
  Utils.log('Adding the PostgreSQL apt repository (apt.postgresql.org) to /etc/apt/sources.list.d.');
  await $.spawn('/usr/share/postgresql-common/pgdg/apt.postgresql.org.sh -y', { requiresRoot: true });
}

/** The PGDG yum repository (download.postgresql.org) for Fedora or RHEL and its rebuilds */
async function addRpmRepository(): Promise<void> {
  const $ = getPty();
  const { data: installed } = await $.spawnSafe('rpm -qa pgdg-fedora-repo pgdg-redhat-repo');
  if (/pgdg-/.test(installed)) {
    return;
  }

  const fedora = await Utils.isFedora();
  const { data: release } = await $.spawn(fedora ? "rpm -E '%fedora'" : "rpm -E '%rhel'");
  const { data: arch } = await $.spawn('uname -m');
  const url = pgdgRepoRpmUrl(fedora, release.trim(), arch.trim());

  Utils.log('Adding the PostgreSQL yum repository (download.postgresql.org).');
  await Utils.installViaPkgMgr(url, undefined, PackageManager.DNF);

  if (!fedora) {
    // RHEL 8 and 9 have a postgresql module that hides PGDG's packages. RHEL 10 has no modules.
    await $.spawnSafe('dnf -qy module disable postgresql', { requiresRoot: true });
  }
}

export function pgdgRepoRpmUrl(fedora: boolean, release: string, arch: string): string {
  const major = release.split('.')[0];
  return fedora
    ? `https://download.postgresql.org/pub/repos/yum/reporpms/F-${major}-${arch}/pgdg-fedora-repo-latest.noarch.rpm`
    : `https://download.postgresql.org/pub/repos/yum/reporpms/EL-${major}-${arch}/pgdg-redhat-repo-latest.noarch.rpm`;
}

async function removeRepository(layout: PostgresLayout): Promise<void> {
  const $ = getPty();
  Utils.log('Removing the PostgreSQL package repository, no PostgreSQL server is left.');

  if (layout === 'debian') {
    await $.spawnSafe('rm -f /etc/apt/sources.list.d/pgdg.sources /etc/apt/sources.list.d/pgdg.list', { requiresRoot: true });
    return;
  }

  await Utils.uninstallViaPkgMgr('pgdg-fedora-repo', undefined, PackageManager.DNF);
  await Utils.uninstallViaPkgMgr('pgdg-redhat-repo', undefined, PackageManager.DNF);
}
