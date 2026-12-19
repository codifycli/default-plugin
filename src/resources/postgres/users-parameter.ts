import { Plan, StatefulParameter, StatefulParameterSetting } from '@codifycli/plugin-core';

import { PostgresConnection, connectForApply, findConnection, queryJson, runSql } from './postgres-client.js';
import { quoteIdent, quoteLiteral, verifyPostgresPassword } from './postgres-sql.js';
import type { PostgresConfig } from './postgres.js';
import { diffItems, withoutUndefined } from '../../utils/database-items.js';

export type PostgresUser = NonNullable<PostgresConfig['users']>[number];

interface RoleRow {
  createdb: boolean;
  hash: null | string;
  name: string;
  superuser: boolean;
}

const sameUser = (a: PostgresUser, b: PostgresUser) => a.name === b.name;

/** A role read from the server, with the fields the config declares. The password only when it matches. */
export function shapeUser(row: RoleRow, desired?: PostgresUser): PostgresUser {
  if (!desired) {
    return withoutUndefined({
      name: row.name,
      superuser: row.superuser || undefined,
      createdb: row.createdb || undefined,
    });
  }

  return withoutUndefined({
    name: row.name,
    password: desired.password !== undefined && verifyPostgresPassword(desired.password, row.name, row.hash)
      ? desired.password
      : undefined,
    superuser: desired.superuser === undefined ? undefined : row.superuser,
    createdb: desired.createdb === undefined ? undefined : row.createdb,
  });
}

export function createRoleSql(user: PostgresUser): string {
  return [
    `CREATE ROLE ${quoteIdent(user.name)} LOGIN`,
    user.superuser ? 'SUPERUSER' : '',
    user.createdb ? 'CREATEDB' : '',
    user.password === undefined ? '' : `PASSWORD ${quoteLiteral(user.password)}`,
  ].filter(Boolean).join(' ') + ';';
}

export function alterRoleSql(desired: PostgresUser, current: PostgresUser): null | string {
  const options = [
    desired.superuser !== undefined && desired.superuser !== current.superuser ? (desired.superuser ? 'SUPERUSER' : 'NOSUPERUSER') : '',
    desired.createdb !== undefined && desired.createdb !== current.createdb ? (desired.createdb ? 'CREATEDB' : 'NOCREATEDB') : '',
    desired.password !== undefined && desired.password !== current.password ? `PASSWORD ${quoteLiteral(desired.password)}` : '',
  ].filter(Boolean);

  return options.length > 0 ? `ALTER ROLE ${quoteIdent(desired.name)} ${options.join(' ')};` : null;
}

async function readRoles(conn: PostgresConnection): Promise<RoleRow[]> {
  // The server's own roles and the current user's (the superuser Codify connects as) aren't listed
  return await queryJson<RoleRow[]>(conn, String.raw`SELECT coalesce(json_agg(json_build_object('name', rolname, 'superuser', rolsuper, 'createdb', rolcreatedb, 'hash', rolpassword) ORDER BY rolname), '[]') FROM pg_authid WHERE rolcanlogin AND rolname NOT LIKE 'pg\_%' AND rolname <> 'postgres' AND rolname <> current_user`) ?? [];
}

function target(plan: Plan<PostgresConfig>): Partial<PostgresConfig> {
  return plan.desiredConfig ?? plan.currentConfig ?? {};
}

/** Login roles. Passwords are compared with the hash stored in pg_authid, never read back. */
export class PostgresUsersParameter extends StatefulParameter<PostgresConfig, PostgresUser[]> {
  getSettings(): StatefulParameterSetting {
    return {
      type: 'array',
      key: 'name',
    };
  }

  async refresh(desired: null | PostgresUser[], config: Partial<PostgresConfig>): Promise<null | PostgresUser[]> {
    const conn = await findConnection(config);
    if (!conn) {
      return null;
    }

    return (await readRoles(conn)).map((row) => shapeUser(row, desired?.find((d) => d.name === row.name)));
  }

  async add(value: PostgresUser[], plan: Plan<PostgresConfig>): Promise<void> {
    // The server may not have been readable during the plan (stopped): compare with what it has now
    const conn = await connectForApply(target(plan));
    const current = (await readRoles(conn)).map((row) => shapeUser(row, value.find((u) => u.name === row.name)));
    await this.apply(conn, value, current.filter((c) => value.some((v) => sameUser(v, c))));
  }

  async modify(newValue: PostgresUser[], previousValue: PostgresUser[], plan: Plan<PostgresConfig>): Promise<void> {
    await this.apply(await connectForApply(target(plan)), newValue, previousValue);
  }

  async remove(value: PostgresUser[], plan: Plan<PostgresConfig>): Promise<void> {
    await this.apply(await connectForApply(target(plan)), [], value);
  }

  private async apply(conn: PostgresConnection, desired: PostgresUser[], current: PostgresUser[]): Promise<void> {
    const { create, remove, update } = diffItems(desired, current, sameUser);

    const statements = [
      ...create.map((user) => createRoleSql(user)),
      ...update.map(({ current: c, desired: d }) => alterRoleSql(d, c)).filter((s): s is string => s !== null),
    ];
    if (statements.length > 0) {
      await runSql(conn, statements.join('\n'));
    }

    for (const user of remove) {
      // eslint-disable-next-line no-await-in-loop
      await dropRole(conn, user.name);
    }
  }
}

/** Gives what the role owns to the current user in every database (tables, the databases themselves), then drops it */
async function dropRole(conn: PostgresConnection, name: string): Promise<void> {
  const databases = await queryJson<string[]>(conn, "SELECT coalesce(json_agg(datname), '[]') FROM pg_database WHERE datallowconn") ?? [];
  for (const database of databases) {
    // eslint-disable-next-line no-await-in-loop
    await runSql(conn, `REASSIGN OWNED BY ${quoteIdent(name)} TO CURRENT_USER;\nDROP OWNED BY ${quoteIdent(name)};`, database);
  }

  await runSql(conn, `DROP ROLE IF EXISTS ${quoteIdent(name)};`);
}
