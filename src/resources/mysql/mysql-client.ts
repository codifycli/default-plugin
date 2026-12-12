import { SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import os from 'node:os';
import path from 'node:path';

import { MysqlFlavor, MysqlInstallation, findInstallation } from './mysql-family.js';
import { account, clientOptionFile } from './mysql-sql.js';
import { ensureServiceRunning, lastJsonLine, waitFor } from '../../utils/services.js';
import { shellArg } from '../../utils/shell-escape.js';
import { withTempFile } from '../../utils/temp-file.js';
import { withoutNulls } from '../../utils/without-nulls.js';

/** Who Codify logs in as: the current OS user over the socket, or root with a password */
export interface MysqlCredentials {
  password?: string;
  user?: string;
}

export interface MysqlConnection {
  credentials: MysqlCredentials;
  installation: MysqlInstallation;
}

export interface MysqlTarget {
  rootPassword?: string;
  version?: string;
}

/**
 * The accounts Codify can administer the server with, in the order they're tried:
 * - Homebrew's MySQL: root, without a password until rootPassword is set.
 * - Homebrew's MariaDB: the current user (unix socket authentication), created by mysql_install_db.
 * - Linux: an account named like the current user with socket authentication, created by `ensureAdminAccount`, so
 *   refresh (which can't run commands as root) can read the server.
 */
export function adminCandidates(installation: MysqlInstallation, rootPassword?: string): MysqlCredentials[] {
  const candidates: MysqlCredentials[] = installation.layout === 'brew' && installation.flavor.id === 'mysql'
    ? [{ user: 'root' }]
    : [{}];

  if (rootPassword !== undefined) {
    candidates.push({ password: rootPassword, user: 'root' });
  }

  return candidates;
}

function clientCommand(installation: MysqlInstallation, optionFile: string, sqlFile: string): string {
  // --defaults-extra-file must come first
  return `${shellArg(path.join(installation.bin, installation.flavor.client))} --defaults-extra-file=${shellArg(optionFile)} --batch --raw --skip-column-names < ${shellArg(sqlFile)}`;
}

/** Runs SQL with the credentials (given through files, so passwords stay off the command line) */
async function run(installation: MysqlInstallation, credentials: MysqlCredentials, sql: string, asRoot = false) {
  return withTempFile(clientOptionFile(credentials), (optionFile) =>
    withTempFile(`${sql}\n`, (sqlFile) => getPty().spawnSafe(clientCommand(installation, optionFile, sqlFile), { requiresRoot: asRoot })));
}

/** Whether a user can log in with a password over the local socket */
export async function canLogIn(installation: MysqlInstallation, user: string, password: string): Promise<boolean> {
  const { status } = await run(installation, { password, user }, 'SELECT 1;');
  return status === SpawnStatus.SUCCESS;
}

/** The server and an account Codify can administer it with, or null (not installed, stopped, no account) */
export async function findConnection(flavor: MysqlFlavor, input: MysqlTarget): Promise<MysqlConnection | null> {
  const target = withoutNulls(input);
  const installation = await findInstallation(flavor, target.version);
  if (!installation) {
    return null;
  }

  for (const credentials of adminCandidates(installation, target.rootPassword)) {
    // eslint-disable-next-line no-await-in-loop
    const { status } = await run(installation, credentials, 'SELECT 1;');
    if (status === SpawnStatus.SUCCESS) {
      return { credentials, installation };
    }
  }

  return null;
}

/** Like findConnection, during an apply: starts the server and creates Codify's admin account on Linux */
export async function connectForApply(flavor: MysqlFlavor, target: MysqlTarget): Promise<MysqlConnection> {
  const installation = await findInstallation(flavor, target.version);
  if (!installation) {
    throw new Error(`${flavor.name} is not installed.`);
  }

  await ensureServiceRunning(installation.service);

  if (installation.layout !== 'brew') {
    // A server that refuses root's login is running: say so instead of waiting for it to start
    let loggedIn = false;
    await waitFor(async () => {
      const { data, status } = await runAsRoot(installation, 'SELECT 1;', target.rootPassword);
      loggedIn = status === SpawnStatus.SUCCESS;
      return loggedIn || isAccessDenied(data);
    }, flavor.name);
    if (!loggedIn) {
      throw new Error(`Codify can't log in to ${flavor.name} as root. If root has a password, set rootPassword to it.`);
    }

    await ensureAdminAccount(installation, target.rootPassword);
  } else {
    await waitFor(async () => (await findConnection(flavor, target)) !== null, flavor.name);
  }

  const connection = await findConnection(flavor, target);
  if (!connection) {
    throw new Error(`Codify can't log in to ${flavor.name} as root. If root has a password, set rootPassword to it.`);
  }

  return connection;
}

/** The client's answer when the server is up but refuses the login (ERROR 1045, 1698) */
export function isAccessDenied(output: string): boolean {
  return /ERROR (1045|1698)\b|Access denied for user/.test(output);
}

/** As the root OS user: root logs in over the socket (auth_socket, unix_socket), or with its password */
async function runAsRoot(installation: MysqlInstallation, sql: string, rootPassword?: string) {
  const first = await run(installation, { user: 'root' }, sql, true);
  if (first.status === SpawnStatus.SUCCESS || rootPassword === undefined) {
    return first;
  }

  return run(installation, { password: rootPassword, user: 'root' }, sql, true);
}

/** Linux: an account for the current OS user that logs in over the socket without a password and can do everything */
async function ensureAdminAccount(installation: MysqlInstallation, rootPassword?: string): Promise<void> {
  const user = os.userInfo().username;
  if (user === 'root') {
    return;
  }

  const admin = account(user, 'localhost');
  if (installation.flavor.id === 'mysql') {
    // Ubuntu loads auth_socket for root, Fedora and RHEL don't. Fails when it's already loaded.
    await runAsRoot(installation, "INSTALL PLUGIN auth_socket SONAME 'auth_socket.so';", rootPassword);
  }

  const identified = installation.flavor.id === 'mysql' ? 'IDENTIFIED WITH auth_socket' : 'IDENTIFIED VIA unix_socket';
  const { status, data } = await runAsRoot(installation, [
    `CREATE USER IF NOT EXISTS ${admin} ${identified};`,
    `GRANT ALL PRIVILEGES ON *.* TO ${admin} WITH GRANT OPTION;`,
  ].join('\n'), rootPassword);

  if (status !== SpawnStatus.SUCCESS) {
    throw new Error(`Codify couldn't create the ${installation.flavor.name} account ${user}@localhost it manages the server with: ${data}`);
  }
}

export async function runSql(connection: MysqlConnection, sql: string): Promise<string> {
  const { status, data } = await run(connection.installation, connection.credentials, sql);
  if (status !== SpawnStatus.SUCCESS) {
    throw new Error(`${connection.installation.flavor.name} statement failed: ${data}`);
  }

  return data;
}

export async function queryJson<T>(connection: MysqlConnection, sql: string): Promise<T> {
  return lastJsonLine(await runSql(connection, sql)) as T;
}

export function logAdminAccount(flavor: MysqlFlavor): void {
  if (!Utils.isMacOS()) {
    Utils.log(`Codify manages ${flavor.name} through an account named ${os.userInfo().username}@localhost that logs in over the local socket, so you can run ${flavor.client} without sudo.`);
  }
}
