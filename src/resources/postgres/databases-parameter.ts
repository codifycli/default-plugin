import { Plan, StatefulParameter, StatefulParameterSetting } from '@codifycli/plugin-core';

import { PostgresConnection, connectForApply, findConnection, queryJson, runSql } from './postgres-client.js';
import { postgresLayout } from './postgres-install.js';
import { extensionInstallHint, quoteIdent } from './postgres-sql.js';
import type { PostgresConfig } from './postgres.js';
import { diffItems, withoutUndefined } from '../../utils/database-items.js';

export type PostgresDatabase = NonNullable<PostgresConfig['databases']>[number];

interface DatabaseRow {
  name: string;
  owner: string;
}

const sameDatabase = (a: PostgresDatabase, b: PostgresDatabase) => a.name === b.name;

/**
 * A database read from the server, with the fields the config declares. Extensions are the ones of the config that
 * are created (extensions created by hand stay and aren't listed). Without a config (import), every field, and the
 * owner only when it isn't the superuser Codify connects as.
 */
export function shapeDatabase(row: DatabaseRow, extensions: string[] | undefined, admin: string, desired?: PostgresDatabase): PostgresDatabase {
  if (!desired) {
    return withoutUndefined({
      name: row.name,
      owner: row.owner === admin ? undefined : row.owner,
      extensions: extensions && extensions.length > 0 ? extensions : undefined,
    });
  }

  return withoutUndefined({
    name: row.name,
    owner: desired.owner === undefined ? undefined : row.owner,
    extensions: desired.extensions === undefined ? undefined : desired.extensions.filter((e) => extensions?.includes(e)),
  });
}

async function readDatabases(conn: PostgresConnection): Promise<{ admin: string; databases: DatabaseRow[] }> {
  const result = await queryJson<{ admin: string; databases: DatabaseRow[] }>(conn, `SELECT json_build_object(
    'admin', current_user,
    'databases', (SELECT coalesce(json_agg(json_build_object('name', d.datname, 'owner', r.rolname) ORDER BY d.datname), '[]')
      FROM pg_database d JOIN pg_roles r ON r.oid = d.datdba WHERE NOT d.datistemplate AND d.datname <> 'postgres'))`);

  return { admin: result?.admin ?? '', databases: result?.databases ?? [] };
}

async function readExtensions(conn: PostgresConnection, database: string): Promise<string[]> {
  return await queryJson<string[]>(conn, "SELECT coalesce(json_agg(extname ORDER BY extname), '[]') FROM pg_extension WHERE extname <> 'plpgsql'", database) ?? [];
}

function target(plan: Plan<PostgresConfig>): Partial<PostgresConfig> {
  return plan.desiredConfig ?? plan.currentConfig ?? {};
}

/** Databases, their owner and extensions. Removing one drops it with everything in it. */
export class PostgresDatabasesParameter extends StatefulParameter<PostgresConfig, PostgresDatabase[]> {
  getSettings(): StatefulParameterSetting {
    return {
      type: 'array',
      key: 'name',
    };
  }

  async refresh(desired: null | PostgresDatabase[], config: Partial<PostgresConfig>): Promise<null | PostgresDatabase[]> {
    const conn = await findConnection(config);
    if (!conn) {
      return null;
    }

    return this.read(conn, desired);
  }

  async add(value: PostgresDatabase[], plan: Plan<PostgresConfig>): Promise<void> {
    // The server may not have been readable during the plan (stopped): compare with what it has now
    const conn = await connectForApply(target(plan));
    const current = (await this.read(conn, value)).filter((c) => value.some((v) => sameDatabase(v, c)));
    await this.apply(conn, value, current);
  }

  async modify(newValue: PostgresDatabase[], previousValue: PostgresDatabase[], plan: Plan<PostgresConfig>): Promise<void> {
    await this.apply(await connectForApply(target(plan)), newValue, previousValue);
  }

  async remove(value: PostgresDatabase[], plan: Plan<PostgresConfig>): Promise<void> {
    await this.apply(await connectForApply(target(plan)), [], value);
  }

  private async read(conn: PostgresConnection, desired: null | PostgresDatabase[]): Promise<PostgresDatabase[]> {
    const { admin, databases } = await readDatabases(conn);

    return Promise.all(databases.map(async (row) => {
      const match = desired?.find((d) => d.name === row.name);
      const needsExtensions = !desired || match?.extensions !== undefined;
      const extensions = needsExtensions ? await readExtensions(conn, row.name) : undefined;
      return shapeDatabase(row, extensions, admin, match);
    }));
  }

  private async apply(conn: PostgresConnection, desired: PostgresDatabase[], current: PostgresDatabase[]): Promise<void> {
    const { create, remove, update } = diffItems(desired, current, sameDatabase);

    for (const database of create) {
      // CREATE DATABASE can't run in a transaction block, so one statement per call
      // eslint-disable-next-line no-await-in-loop
      await runSql(conn, `CREATE DATABASE ${quoteIdent(database.name)}${database.owner ? ` OWNER ${quoteIdent(database.owner)}` : ''};`);
      // eslint-disable-next-line no-await-in-loop
      await createExtensions(conn, database.name, database.extensions ?? []);
    }

    for (const { current: c, desired: d } of update) {
      if (d.owner !== undefined && d.owner !== c.owner) {
        // eslint-disable-next-line no-await-in-loop
        await runSql(conn, `ALTER DATABASE ${quoteIdent(d.name)} OWNER TO ${quoteIdent(d.owner)};`);
      }

      // eslint-disable-next-line no-await-in-loop
      await createExtensions(conn, d.name, (d.extensions ?? []).filter((e) => !c.extensions?.includes(e)));
    }

    for (const database of remove) {
      // FORCE disconnects the apps still connected to it (PostgreSQL 13+)
      // eslint-disable-next-line no-await-in-loop
      await runSql(conn, `DROP DATABASE IF EXISTS ${quoteIdent(database.name)} WITH (FORCE);`);
    }
  }
}

async function createExtensions(conn: PostgresConnection, database: string, extensions: string[]): Promise<void> {
  for (const extension of extensions) {
    try {
      // eslint-disable-next-line no-await-in-loop
      await runSql(conn, `CREATE EXTENSION IF NOT EXISTS ${quoteIdent(extension)};`, database);
    } catch (error) {
      throw new Error(`Couldn't create the extension ${extension} in the database ${database}. ${extensionInstallHint(extension, conn.major, postgresLayout())}\n${(error as Error).message}`);
    }
  }
}
