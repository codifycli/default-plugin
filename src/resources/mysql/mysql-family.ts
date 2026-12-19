import { FileUtils, PackageManager, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { ServerSettingValue, formulaVersion, parseClientVersion, parseServerOptionFile, serverOptionFile, versionMatches } from './mysql-sql.js';
import { ServiceRef, setAutoStart } from '../../utils/services.js';
import { shellArg } from '../../utils/shell-escape.js';
import { withTempFile } from '../../utils/temp-file.js';

/** MySQL and MariaDB are installed and managed the same way. A flavor holds what differs. */
export interface MysqlFlavor {
  /** Client binary */
  client: string;
  id: 'mariadb' | 'mysql';
  name: string;
  other: 'mariadb' | 'mysql';
}

export const MYSQL: MysqlFlavor = { client: 'mysql', id: 'mysql', name: 'MySQL', other: 'mariadb' };
export const MARIADB: MysqlFlavor = { client: 'mariadb', id: 'mariadb', name: 'MariaDB', other: 'mysql' };

export const DEFAULT_MYSQL_PORT = 3306;

export type MysqlLayout = 'arch' | 'brew' | 'debian' | 'rpm';

/** An installed server */
export interface MysqlInstallation {
  bin: string;
  dataDir: string;
  flavor: MysqlFlavor;
  /** Homebrew formula (mysql, mysql@8.4) */
  formula?: string;
  layout: MysqlLayout;
  /** Option file Codify writes the port and settings to */
  optionFile: string;
  /** Linux server packages */
  packages: string[];
  service: ServiceRef;
  version?: string;
}

export function mysqlLayout(flavor: MysqlFlavor): MysqlLayout {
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

  throw new Error(`${flavor.name} can be installed on macOS, ${flavor.id === 'mysql' ? 'Ubuntu based' : 'Debian based'}, Red Hat based (Fedora, RHEL, Rocky, Alma)${flavor.id === 'mariadb' ? ' and Arch based (Arch, Manjaro, EndeavourOS)' : ''} systems.`);
}

export function optionFilePath(flavor: MysqlFlavor, layout: MysqlLayout, brewPrefix = ''): string {
  switch (layout) {
    case 'brew': {
      return path.join(brewPrefix, 'etc', 'my.cnf.d', 'codify.cnf');
    }

    case 'debian': {
      return `/etc/mysql/${flavor.id === 'mysql' ? 'mysql' : 'mariadb'}.conf.d/99-codify.cnf`;
    }

    // Arch's /etc/my.cnf includes /etc/my.cnf.d too
    case 'arch':
    case 'rpm': {
      return '/etc/my.cnf.d/99-codify.cnf';
    }
  }
}

export function linuxServiceName(flavor: MysqlFlavor, layout: MysqlLayout): string {
  if (flavor.id === 'mariadb') {
    return 'mariadb';
  }

  return layout === 'debian' ? 'mysql' : 'mysqld';
}

/** Formulae of the flavor in `brew list --formula -1` (mysql, mysql@8.4) */
export function parseBrewFormulae(output: string, flavor: MysqlFlavor): string[] {
  const pattern = new RegExp(`^${flavor.id}(@[\\d.]+)?$`);
  return output.split(/\r?\n/).map((l) => l.trim()).filter((l) => pattern.test(l));
}

/** The formula for a version: the versioned one, else the unversioned one */
export function pickFormula(formulae: string[], desired?: string): string | undefined {
  if (desired) {
    const versioned = formulae.find((f) => {
      const v = formulaVersion(f);
      return v !== undefined && (v === desired || versionMatches(desired, v) || versionMatches(v, desired));
    });
    if (versioned) {
      return versioned;
    }
  }

  return formulae.find((f) => !f.includes('@')) ?? formulae[0];
}

/** Server packages in `dpkg-query -W -f='${db:Status-Abbrev} ${Package}\n'` output */
export function parseDpkgServerPackages(output: string, flavor: MysqlFlavor): string[] {
  return output.split(/\r?\n/)
    .map((line) => /^ii\s+(\S+)/.exec(line.trim())?.[1])
    .filter((pkg): pkg is string => Boolean(pkg) && new RegExp(`^${flavor.id}-server(-core)?(-[\\d.]+)?$`).test(pkg!));
}

let cachedBrewPrefix: string | undefined;

async function brewPrefix(): Promise<string> {
  if (!cachedBrewPrefix) {
    const { data } = await getPty().spawn('brew --prefix', { interactive: true });
    cachedBrewPrefix = data.trim().split(/\r?\n/).at(-1)!.trim();
  }

  return cachedBrewPrefix;
}

async function brewFormulae(flavor: MysqlFlavor): Promise<string[]> {
  const { status, data } = await getPty().spawnSafe('brew list --formula -1', {
    env: { HOMEBREW_NO_AUTO_UPDATE: 1 },
    interactive: true,
  });
  return status === SpawnStatus.SUCCESS ? parseBrewFormulae(data, flavor) : [];
}

/** The package manager of a Linux layout */
export function linuxPackageManager(layout: MysqlLayout): PackageManager {
  return { arch: PackageManager.PACMAN, brew: PackageManager.BREW, debian: PackageManager.APT, rpm: PackageManager.DNF }[layout];
}

async function linuxServerPackages(flavor: MysqlFlavor, layout: MysqlLayout): Promise<string[]> {
  const $ = getPty();
  if (layout === 'arch') {
    // Arch packages MariaDB as `mariadb`. MySQL only comes from the AUR (mysql, mysql80...)
    const names = flavor.id === 'mariadb' ? ['mariadb'] : ['mysql', 'mysql80', 'mysql84'];
    const { data } = await $.spawnSafe(`pacman -Qq ${names.join(' ')}`);
    const installed = new Set(data.split(/\r?\n/).map((l) => l.trim()));
    return names.filter((n) => installed.has(n));
  }

  if (layout === 'debian') {
    const pattern = shellArg(`${flavor.id}-server*`);
    const { data } = await $.spawnSafe(`dpkg-query -W -f='\${db:Status-Abbrev} \${Package}\\n' ${pattern}`);
    return parseDpkgServerPackages(data, flavor);
  }

  const patterns = flavor.id === 'mysql' ? "'community-mysql-server' 'mysql-server'" : "'mariadb-server'";
  const { data } = await $.spawnSafe(`rpm -qa --qf '%{NAME}\\n' ${patterns}`);
  return data.split(/\r?\n/).map((l) => l.trim()).filter((l) => /^[\w.-]+-server$/.test(l));
}

async function clientVersion(bin: string, flavor: MysqlFlavor): Promise<string | undefined> {
  const { status, data } = await getPty().spawnSafe(`${shellArg(path.join(bin, flavor.client))} --version`);
  return status === SpawnStatus.SUCCESS ? parseClientVersion(data) : undefined;
}

/** The installed server of the flavor, or null */
export async function findInstallation(flavor: MysqlFlavor, desiredVersion?: string): Promise<MysqlInstallation | null> {
  const layout = mysqlLayout(flavor);

  if (layout === 'brew') {
    const formula = pickFormula(await brewFormulae(flavor), desiredVersion);
    if (!formula) {
      return null;
    }

    const prefix = await brewPrefix();
    const bin = path.join(prefix, 'opt', formula, 'bin');
    return {
      bin,
      dataDir: path.join(prefix, 'var', 'mysql'),
      flavor,
      formula,
      layout,
      optionFile: optionFilePath(flavor, layout, prefix),
      packages: [],
      service: { brew: formula },
      version: await clientVersion(bin, flavor) ?? formulaVersion(formula),
    };
  }

  const packages = await linuxServerPackages(flavor, layout);
  if (packages.length === 0) {
    return null;
  }

  return {
    bin: '/usr/bin',
    dataDir: '/var/lib/mysql',
    flavor,
    layout,
    optionFile: optionFilePath(flavor, layout),
    packages,
    service: { systemd: linuxServiceName(flavor, layout) },
    version: await clientVersion('/usr/bin', flavor),
  };
}

async function assertNoConflict(flavor: MysqlFlavor): Promise<void> {
  const other = flavor.id === 'mysql' ? MARIADB : MYSQL;
  if (await findInstallation(other)) {
    throw new Error(`${other.name} is installed. ${flavor.name} and ${other.name} can't be installed together: both provide the mysqld server and use the same data directory. Uninstall ${other.name} first (codify destroy ${other.id}).`);
  }
}

/** The Homebrew formula for a version: mysql@8.4 when it exists, else mysql when its version matches */
async function resolveFormula(flavor: MysqlFlavor, version?: string): Promise<string> {
  if (!version) {
    return flavor.id;
  }

  const $ = getPty();
  const env = { HOMEBREW_NO_AUTO_UPDATE: 1 };
  const versioned = `${flavor.id}@${version}`;
  if ((await $.spawnSafe(`brew info --formula ${shellArg(versioned)}`, { env, interactive: true })).status === SpawnStatus.SUCCESS) {
    return versioned;
  }

  const { status, data } = await $.spawnSafe(`brew info --json=v2 --formula ${flavor.id}`, { env, interactive: true });
  const stable = status === SpawnStatus.SUCCESS ? /"stable":\s*"([^"]+)"/.exec(data)?.[1] : undefined;
  if (stable && versionMatches(version, stable)) {
    return flavor.id;
  }

  throw new Error(`Homebrew has no ${flavor.name} ${version}. Its formulae are ${flavor.id}${stable ? ` (${stable})` : ''} and the versioned ${flavor.id}@<version> ones: brew search ${flavor.id} lists them.`);
}

/** Installs the server, starts it and returns it */
export async function installServer(flavor: MysqlFlavor, version: string | undefined, autoStart: boolean): Promise<MysqlInstallation> {
  const layout = mysqlLayout(flavor);
  await assertNoConflict(flavor);

  if (layout === 'brew') {
    const formula = await resolveFormula(flavor, version);
    // The formula's post-install creates the data directory: root without a password for MySQL, root and the current
    // user with unix socket authentication for MariaDB
    await Utils.installViaPkgMgr(formula, undefined, PackageManager.BREW);
    if (formula.includes('@')) {
      // Versioned formulae are keg-only: not linked into the Homebrew bin folder
      await FileUtils.addPathToShellRc(path.join(await brewPrefix(), 'opt', formula, 'bin'), false);
    }
  } else if (layout === 'arch') {
    if (flavor.id === 'mysql') {
      throw new Error('MySQL isn\'t in the Arch repositories, only in the AUR. Use the mariadb resource, which Arch packages, or install MySQL with the aur resource.');
    }

    if (version) {
      Utils.log(`${flavor.name}: version is only used on macOS. On Linux Codify installs the version your distribution packages.`);
    }

    await Utils.installViaPkgMgr('mariadb', undefined, PackageManager.PACMAN);
    // Unlike Debian and Fedora, Arch's package doesn't create the data directory: the service can't start without it
    if (!(await FileUtils.dirExists('/var/lib/mysql/mysql'))) {
      Utils.log('Creating the MariaDB data directory in /var/lib/mysql (mariadb-install-db).');
      await getPty().spawn('mariadb-install-db --user=mysql --basedir=/usr --datadir=/var/lib/mysql', { requiresRoot: true });
    }
  } else {
    if (flavor.id === 'mysql' && await Utils.isDebian()) {
      throw new Error('MySQL isn\'t packaged for Debian: its default-mysql-server package installs MariaDB. Use the mariadb resource instead.');
    }

    if (version) {
      Utils.log(`${flavor.name}: version is only used on macOS. On Linux Codify installs the version your distribution packages.`);
    }

    let pkg = `${flavor.id}-server`;
    if (layout === 'rpm' && flavor.id === 'mysql') {
      // Fedora names it community-mysql-server, RHEL and its rebuilds mysql-server
      const { status } = await getPty().spawnSafe('dnf -q info community-mysql-server');
      pkg = status === SpawnStatus.SUCCESS ? 'community-mysql-server' : 'mysql-server';
    }

    await Utils.installViaPkgMgr(pkg, undefined, layout === 'debian' ? PackageManager.APT : PackageManager.DNF);
  }

  const installation = await findInstallation(flavor, version);
  if (!installation) {
    throw new Error(`${flavor.name} was installed but Codify can't find it.`);
  }

  await setAutoStart(installation.service, autoStart);
  return installation;
}

export async function uninstallServer(installation: MysqlInstallation): Promise<void> {
  const $ = getPty();
  await setAutoStart(installation.service, false);

  if (installation.layout === 'brew') {
    await Utils.uninstallViaPkgMgr(installation.formula!, undefined, PackageManager.BREW);
    await fs.rm(installation.dataDir, { force: true, recursive: true });
    await fs.rm(installation.optionFile, { force: true });
    await removeStockMyCnf(installation);
    await FileUtils.removeLineFromShellRc(`export PATH="${installation.bin}:$PATH"`);
  } else {
    for (const pkg of installation.packages) {
      // eslint-disable-next-line no-await-in-loop
      await Utils.uninstallViaPkgMgr(pkg, undefined, linuxPackageManager(installation.layout));
    }

    await $.spawnSafe(`rm -rf ${shellArg(installation.dataDir)} ${shellArg(installation.optionFile)}`, { requiresRoot: true });
  }

  Utils.log(`Deleted the ${installation.flavor.name} data directory ${installation.dataDir}.`);
}

/**
 * Whether a Homebrew my.cnf only holds what the formulae write (MySQL: bind-address and mysqlx-bind-address, MariaDB:
 * [client-server] and an !includedir) plus the !includedir Codify adds. brew uninstall keeps it, and MariaDB's server
 * refuses to start with MySQL's mysqlx-bind-address in it.
 */
export function isStockBrewMyCnf(contents: string, includeDir: string): boolean {
  const allowed = [
    /^\[(mysqld|client-server|client)\]$/,
    /^(mysqlx-)?bind-address\s*=\s*127\.0\.0\.1$/,
  ];

  return contents.split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#') && !l.startsWith(';'))
    .every((l) => l === `!includedir ${includeDir}` || allowed.some((re) => re.test(l)));
}

/** Removes Homebrew's my.cnf after an uninstall when nobody changed it, so the other flavor can be installed */
async function removeStockMyCnf(installation: MysqlInstallation): Promise<void> {
  const includeDir = path.dirname(installation.optionFile);
  const myCnf = path.join(path.dirname(includeDir), 'my.cnf');
  const contents = await fs.readFile(myCnf, 'utf8').catch(() => null);
  if (contents === null || !isStockBrewMyCnf(contents, includeDir)) {
    return;
  }

  await fs.rm(myCnf, { force: true });
  Utils.log(`Deleted ${myCnf}, the default ${installation.flavor.name} configuration Homebrew left behind.`);
}

/** The options in Codify's option file (port and settings) */
export async function readServerOptions(installation: MysqlInstallation): Promise<Record<string, string>> {
  const contents = await fs.readFile(installation.optionFile, 'utf8').catch(() => '');
  return parseServerOptionFile(contents);
}

/** Writes Codify's option file, or removes it when there is nothing to set. The server must be restarted after. */
export async function writeServerOptions(
  installation: MysqlInstallation,
  port: number | undefined,
  settings: Record<string, ServerSettingValue>,
): Promise<void> {
  const empty = port === undefined && Object.keys(settings).length === 0;
  const contents = serverOptionFile(port, settings, installation.flavor.id);
  const $ = getPty();

  if (installation.layout === 'brew') {
    if (empty) {
      await fs.rm(installation.optionFile, { force: true });
      return;
    }

    await fs.mkdir(path.dirname(installation.optionFile), { recursive: true });
    await fs.writeFile(installation.optionFile, contents, 'utf8');
    await ensureIncludeDir(path.join(path.dirname(path.dirname(installation.optionFile)), 'my.cnf'), path.dirname(installation.optionFile));
    return;
  }

  if (empty) {
    await $.spawnSafe(`rm -f ${shellArg(installation.optionFile)}`, { requiresRoot: true });
    return;
  }

  Utils.log(`Writing the ${installation.flavor.name} port and settings to ${installation.optionFile}.`);
  await withTempFile(contents, (file) => $.spawn(`install -D -m 644 ${shellArg(file)} ${shellArg(installation.optionFile)}`, { requiresRoot: true }));
}

/** Homebrew's my.cnf for MySQL doesn't read my.cnf.d (MariaDB's does) */
async function ensureIncludeDir(myCnf: string, dir: string): Promise<void> {
  const contents = await fs.readFile(myCnf, 'utf8').catch(() => '');
  const line = `!includedir ${dir}`;
  if (contents.split('\n').some((l) => l.trim() === line)) {
    return;
  }

  Utils.log(`Adding "${line}" to ${myCnf}, so the server reads the settings Codify writes.`);
  await fs.writeFile(myCnf, `${contents}${contents && !contents.endsWith('\n') ? '\n' : ''}${line}\n`, 'utf8');
}
