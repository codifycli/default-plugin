import { PackageManager, SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import fs from 'node:fs/promises';
import path from 'node:path';

import { ServiceRef, ensureServiceRunning, setAutoStart, waitFor } from '../../utils/services.js';
import { shellArg } from '../../utils/shell-escape.js';
import { withTempFile } from '../../utils/temp-file.js';
import { withoutNulls } from '../../utils/without-nulls.js';

/** Redis and Valkey (the Linux Foundation's fork of Redis 7.2) are installed and managed the same way */
export interface RedisFlavor {
  /** Debian and Ubuntu package and service */
  debianPackage: string;
  id: 'redis' | 'valkey';
  name: string;
  other: 'redis' | 'valkey';
}

export const REDIS: RedisFlavor = { debianPackage: 'redis-server', id: 'redis', name: 'Redis', other: 'valkey' };
export const VALKEY: RedisFlavor = { debianPackage: 'valkey-server', id: 'valkey', name: 'Valkey', other: 'redis' };

export const DEFAULT_REDIS_PORT = 6379;

export type RedisLayout = 'arch' | 'brew' | 'debian' | 'rpm';

export interface RedisInstallation {
  cli: string;
  configFile: string;
  dataDir: string;
  flavor: RedisFlavor;
  layout: RedisLayout;
  service: ServiceRef;
}

export function redisLayout(flavor: RedisFlavor): RedisLayout {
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

  throw new Error(`${flavor.name} can be installed on macOS, Debian based (Debian, Ubuntu, Mint), Red Hat based (Fedora, RHEL, Rocky, Alma) and Arch based (Arch, Manjaro, EndeavourOS) systems.`);
}

export function redisInstallation(flavor: RedisFlavor, layout: RedisLayout, brewPrefix = ''): RedisInstallation {
  if (layout === 'brew') {
    return {
      cli: path.join(brewPrefix, 'bin', `${flavor.id}-cli`),
      configFile: path.join(brewPrefix, 'etc', `${flavor.id}.conf`),
      dataDir: path.join(brewPrefix, 'var', 'db', flavor.id),
      flavor,
      layout,
      service: { brew: flavor.id },
    };
  }

  return {
    cli: `/usr/bin/${flavor.id}-cli`,
    configFile: `/etc/${flavor.id}/${flavor.id}.conf`,
    dataDir: `/var/lib/${flavor.id}`,
    flavor,
    layout,
    service: { systemd: layout === 'debian' ? flavor.debianPackage : flavor.id },
  };
}

function linuxPackage(flavor: RedisFlavor, layout: RedisLayout): string {
  return layout === 'debian' ? flavor.debianPackage : flavor.id;
}

function linuxPackageManager(layout: RedisLayout): PackageManager {
  return { arch: PackageManager.PACMAN, brew: PackageManager.BREW, debian: PackageManager.APT, rpm: PackageManager.DNF }[layout];
}

let cachedBrewPrefix: string | undefined;

async function brewPrefix(): Promise<string> {
  if (!cachedBrewPrefix) {
    const { data } = await getPty().spawn('brew --prefix', { interactive: true });
    cachedBrewPrefix = data.trim().split(/\r?\n/).at(-1)!.trim();
  }

  return cachedBrewPrefix;
}

async function isInstalled(flavor: RedisFlavor, layout: RedisLayout): Promise<boolean> {
  const $ = getPty();
  switch (layout) {
    case 'brew': {
      const { data, status } = await $.spawnSafe('brew list --formula -1', { env: { HOMEBREW_NO_AUTO_UPDATE: 1 }, interactive: true });
      return status === SpawnStatus.SUCCESS && data.split(/\r?\n/).some((line) => line.trim() === flavor.id);
    }

    case 'debian': {
      const { data } = await $.spawnSafe(`dpkg-query -W -f='\${db:Status-Abbrev}' ${linuxPackage(flavor, layout)}`);
      return data.trim().startsWith('ii');
    }

    case 'rpm': {
      // Fedora's valkey-compat-redis provides "redis": ask for the package by its own name
      const { data, status } = await $.spawnSafe(`rpm -q --qf '%{NAME}\\n' ${linuxPackage(flavor, layout)}`);
      return status === SpawnStatus.SUCCESS && data.trim() === flavor.id;
    }

    case 'arch': {
      // -Qq prints the installed package's own name, never one it provides
      const { data, status } = await $.spawnSafe(`pacman -Qq ${flavor.id}`);
      return status === SpawnStatus.SUCCESS && data.trim() === flavor.id;
    }
  }
}

export async function findInstallation(flavor: RedisFlavor): Promise<RedisInstallation | null> {
  const layout = redisLayout(flavor);
  if (!(await isInstalled(flavor, layout))) {
    return null;
  }

  return redisInstallation(flavor, layout, layout === 'brew' ? await brewPrefix() : '');
}

export async function installServer(flavor: RedisFlavor, autoStart: boolean): Promise<RedisInstallation> {
  const layout = redisLayout(flavor);
  const other = flavor.id === 'redis' ? VALKEY : REDIS;
  if (await isInstalled(other, layout)) {
    throw new Error(`${other.name} is installed. ${flavor.name} and ${other.name} can't be installed together: both use port ${DEFAULT_REDIS_PORT} and Homebrew links the same commands. Uninstall ${other.name} first (codify destroy ${other.id}).`);
  }

  switch (layout) {
    case 'brew': {
      await Utils.installViaPkgMgr(flavor.id, undefined, PackageManager.BREW);
      break;
    }

    case 'debian': {
      try {
        await Utils.installViaPkgMgr(flavor.debianPackage, undefined, PackageManager.APT);
      } catch (error) {
        throw new Error(`Couldn't install ${flavor.debianPackage}. ${flavor.id === 'valkey' ? 'Valkey is packaged from Debian 13 and Ubuntu 24.10. On older releases use the redis resource.' : ''}\n${(error as Error).message}`);
      }

      break;
    }

    case 'rpm': {
      const { status } = await getPty().spawnSafe(`dnf -q info ${flavor.id}`);
      if (status !== SpawnStatus.SUCCESS && flavor.id === 'redis') {
        throw new Error('This system has no redis package: Fedora 41+ and RHEL 10 ship Valkey in its place. Use the valkey resource, which works with the same clients.');
      }

      await Utils.installViaPkgMgr(flavor.id, undefined, PackageManager.DNF);
      break;
    }

    case 'arch': {
      if (flavor.id === 'redis') {
        throw new Error('Arch replaced Redis with Valkey in 2024: redis is only in the AUR now. Use the valkey resource, which works with the same clients, or install redis with the aur resource.');
      }

      await Utils.installViaPkgMgr(flavor.id, undefined, PackageManager.PACMAN);
      break;
    }
  }

  const installation = await findInstallation(flavor);
  if (!installation) {
    throw new Error(`${flavor.name} was installed but Codify can't find it.`);
  }

  await setAutoStart(installation.service, autoStart);
  return installation;
}

export async function uninstallServer(installation: RedisInstallation): Promise<void> {
  await setAutoStart(installation.service, false);

  const { flavor, layout } = installation;
  if (layout === 'brew') {
    await Utils.uninstallViaPkgMgr(flavor.id, undefined, PackageManager.BREW);
    // Homebrew keeps the config file, with the port and password Codify saved in it: a new install would start with
    // them. Kept aside like rpm does with changed config files.
    const backup = `${installation.configFile}.codify-backup`;
    await fs.rename(installation.configFile, backup).then(
      () => Utils.log(`Moved ${installation.configFile} to ${backup}, so a new install starts with the default config.`),
      () => {},
    );
  } else {
    await Utils.uninstallViaPkgMgr(linuxPackage(flavor, layout), undefined, linuxPackageManager(layout));
  }

  Utils.log(`${flavor.name} was uninstalled. Its data (dump.rdb, appendonly files) stays in ${installation.dataDir}.`);
}

/** A string as one argument of a redis-cli input line ("a \"b\"") */
export function quoteRedisArg(value: string): string {
  return `"${value.replaceAll('\\', '\\\\').replaceAll('"', String.raw`\"`).replaceAll('\n', String.raw`\n`)}"`;
}

/** Errors redis-cli prints for an error reply when it reads commands from stdin */
export function isRedisError(output: string): boolean {
  return /^(\(error\) )?(ERR|NOAUTH|WRONGPASS|WRONGTYPE|NOPERM|LOADING|MISCONF|READONLY)\b/m.test(output);
}

export interface RedisConnection {
  installation: RedisInstallation;
  password?: string;
  port: number;
}

/**
 * Runs commands with redis-cli. They (and AUTH) go through a file, so the password is never on the command line.
 * Returns the output of the commands after AUTH.
 */
export async function runCommands(connection: RedisConnection, commands: string[]): Promise<{ output: string; status: SpawnStatus }> {
  const lines = [
    ...(connection.password === undefined ? [] : [`AUTH ${quoteRedisArg(connection.password)}`]),
    ...commands,
  ];

  const { data, status } = await withTempFile(`${lines.join('\n')}\n`, (file) =>
    getPty().spawnSafe(`${shellArg(connection.installation.cli)} --no-auth-warning -p ${connection.port} < ${shellArg(file)}`));

  const outputLines = data.split(/\r?\n/);
  const output = (connection.password === undefined ? outputLines : outputLines.slice(1)).join('\n').trim();
  const authFailed = connection.password !== undefined && !/^OK/.test(outputLines[0]?.trim() ?? '');

  return {
    output,
    status: status === SpawnStatus.SUCCESS && !authFailed && !isRedisError(output) ? SpawnStatus.SUCCESS : SpawnStatus.ERROR,
  };
}

export interface RedisTarget {
  /** The port used before this apply, when it changes */
  fallbackPort?: number;
  password?: string;
  port?: number;
}

function candidatePorts(target: RedisTarget): number[] {
  return [...new Set([target.port, target.fallbackPort, DEFAULT_REDIS_PORT].filter((p): p is number => p !== undefined && p !== null))];
}

/** Whether a server answers PING without a password: 'pong', or 'auth' when it asks for one */
export async function probeServer(installation: RedisInstallation, target: RedisTarget): Promise<'auth' | 'pong' | null> {
  for (const port of candidatePorts(target)) {
    // eslint-disable-next-line no-await-in-loop
    const { output } = await runCommands({ installation, port }, ['PING']);
    if (output.includes('PONG')) {
      return 'pong';
    }

    if (/NOAUTH|WRONGPASS/.test(output)) {
      return 'auth';
    }
  }

  return null;
}

/**
 * The server and how to talk to it: the port in the config, else the default one, without a password, else with the
 * password in the config. null when it isn't installed, doesn't answer or has another password.
 */
export async function findConnection(flavor: RedisFlavor, input: RedisTarget): Promise<RedisConnection | null> {
  const target = withoutNulls(input);
  const installation = await findInstallation(flavor);
  if (!installation) {
    return null;
  }

  const passwords = target.password === undefined ? [undefined] : [undefined, target.password];
  for (const port of candidatePorts(target)) {
    for (const password of passwords) {
      const connection = { installation, password, port };
      // eslint-disable-next-line no-await-in-loop
      const { output, status } = await runCommands(connection, ['PING']);
      if (status === SpawnStatus.SUCCESS && output.includes('PONG')) {
        return connection;
      }
    }
  }

  return null;
}

export async function connectForApply(flavor: RedisFlavor, target: RedisTarget): Promise<RedisConnection> {
  const installation = await findInstallation(flavor);
  if (!installation) {
    throw new Error(`${flavor.name} is not installed.`);
  }

  await ensureServiceRunning(installation.service);
  await waitFor(async () => (await probeServer(installation, target)) !== null, flavor.name);

  const connection = await findConnection(flavor, target);
  if (!connection) {
    throw new Error(`${flavor.name} asks for a password that isn't the one in the config, so Codify can't change it. Put the current password in the config, or reset it with: ${flavor.id}-cli -a <current password> CONFIG SET requirepass <new password>`);
  }

  return connection;
}

/** `CONFIG GET *` output (name, value, name, value...) as an object */
export function parseConfigGet(output: string): Record<string, string> {
  const lines = output.split(/\r?\n/);
  const result: Record<string, string> = {};
  for (let i = 0; i + 1 < lines.length; i += 2) {
    result[lines[i].trim()] = lines[i + 1].trim();
  }

  return result;
}

/** Sets values with CONFIG SET and saves them to the config file with CONFIG REWRITE */
export async function setConfig(connection: RedisConnection, values: Record<string, string>): Promise<void> {
  const commands = Object.entries(values).map(([key, value]) => `CONFIG SET ${quoteRedisArg(key)} ${quoteRedisArg(value)}`);
  if (commands.length === 0) {
    return;
  }

  const { output, status } = await runCommands(connection, [...commands, 'CONFIG REWRITE']);
  if (status !== SpawnStatus.SUCCESS) {
    throw new Error(`${connection.installation.flavor.name} didn't accept the settings: ${output}`);
  }
}
