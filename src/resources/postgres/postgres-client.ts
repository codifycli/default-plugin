import { SpawnStatus, Utils, getPty } from '@codifycli/plugin-core';
import os from 'node:os';

import { PostgresPaths, installedMajors, pathsFor, pickMajor, postgresLayout } from './postgres-install.js';
import { quoteIdent, quoteLiteral } from './postgres-sql.js';
import { ensureServiceRunning, lastJsonLine, waitFor } from '../../utils/services.js';
import { withoutNulls } from '../../utils/without-nulls.js';
import { shellArg } from '../../utils/shell-escape.js';
import { withTempFile } from '../../utils/temp-file.js';

export const DEFAULT_POSTGRES_PORT = 5432;

/**
 * A connection to the server as its superuser: the current user's role. Homebrew's initdb makes the current user the
 * superuser. On Linux Codify creates a superuser role named like the current user (`ensureAdminRole`), so psql works
 * without `sudo -u postgres` and refresh, which can't run commands as root, can read the server.
 */
export interface PostgresConnection {
  major: string;
  paths: PostgresPaths;
  port: number;
}

export interface PostgresTarget {
  port?: number;
  version?: string;
}

function candidatePorts(port?: number): number[] {
  // Debian gives a second cluster the next port
  return [...new Set([port, DEFAULT_POSTGRES_PORT, DEFAULT_POSTGRES_PORT + 1].filter((p): p is number => p !== undefined))];
}

function psql(conn: Omit<PostgresConnection, 'port'> & { port: number }, database = 'postgres'): string {
  return `${shellArg(`${conn.paths.bin}/psql`)} -X -q -A -t -v ON_ERROR_STOP=1 -h ${shellArg(conn.paths.socketDir)} -p ${conn.port} -d ${shellArg(database)}`;
}

/** The server Codify manages and the port it answers on as the current user, or null (not installed, stopped) */
export async function findConnection(input: PostgresTarget): Promise<PostgresConnection | null> {
  const target = withoutNulls(input);
  const major = pickMajor(await installedMajors(), target.version);
  if (!major) {
    return null;
  }

  const paths = await pathsFor(major);
  for (const port of candidatePorts(target.port)) {
    // eslint-disable-next-line no-await-in-loop
    const { status } = await getPty().spawnSafe(`${psql({ major, paths, port })} -c 'SELECT 1'`);
    if (status === SpawnStatus.SUCCESS) {
      return { major, paths, port };
    }
  }

  return null;
}

/** Like findConnection, during an apply: starts the server and creates the current user's role when needed */
export async function connectForApply(target: PostgresTarget): Promise<PostgresConnection> {
  const existing = await findConnection(target);
  if (existing) {
    return existing;
  }

  const major = pickMajor(await installedMajors(), target.version);
  if (!major) {
    throw new Error('PostgreSQL is not installed.');
  }

  const paths = await pathsFor(major);
  await ensureServiceRunning(paths.service);

  let port: number | undefined;
  await waitFor(async () => {
    for (const candidate of candidatePorts(target.port)) {
      // eslint-disable-next-line no-await-in-loop
      const { status } = await getPty().spawnSafe(`${shellArg(`${paths.bin}/pg_isready`)} -q -h ${shellArg(paths.socketDir)} -p ${candidate}`);
      if (status === SpawnStatus.SUCCESS) {
        port = candidate;
        return true;
      }
    }

    return false;
  }, `PostgreSQL ${major}`);

  const conn = { major, paths, port: port! };
  await ensureAdminRole(conn);
  return conn;
}

/**
 * Linux: a superuser role and a database named like the current user, created as the postgres OS user (peer
 * authentication). Then `psql` alone connects, as on macOS.
 */
export async function ensureAdminRole(conn: PostgresConnection): Promise<void> {
  if (postgresLayout() === 'brew') {
    return;
  }

  const user = os.userInfo().username;
  const sql = [
    `SELECT format('CREATE ROLE %I LOGIN SUPERUSER', ${quoteLiteral(user)}) WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = ${quoteLiteral(user)}) \\gexec`,
    `SELECT format('CREATE DATABASE %I OWNER %I', ${quoteLiteral(user)}, ${quoteLiteral(user)}) WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = ${quoteLiteral(user)}) \\gexec`,
    '',
  ].join('\n');

  Utils.log(`Creating a PostgreSQL superuser role named ${user}, so psql connects without sudo -u postgres.`);
  await withTempFile(sql, (file) => getPty().spawn(`runuser -u postgres -- ${psql(conn)} < ${shellArg(file)}`, { requiresRoot: true }));
}

/** Runs SQL as the superuser and returns the output (statements go through a file, so passwords stay off the command line) */
export async function runSql(conn: PostgresConnection, sql: string, database?: string): Promise<string> {
  const { data } = await withTempFile(`${sql}\n`, (file) => getPty().spawn(`${psql(conn, database)} < ${shellArg(file)}`));
  return data;
}

/** Runs a query that returns one JSON value (ex: `SELECT json_agg(...)`) */
export async function queryJson<T>(conn: PostgresConnection, sql: string, database?: string): Promise<T> {
  const { status, data } = await withTempFile(`${sql}\n`, (file) => getPty().spawnSafe(`${psql(conn, database)} < ${shellArg(file)}`));
  if (status !== SpawnStatus.SUCCESS) {
    throw new Error(`PostgreSQL query failed: ${data}`);
  }

  return lastJsonLine(data) as T;
}

export { quoteIdent, quoteLiteral };
