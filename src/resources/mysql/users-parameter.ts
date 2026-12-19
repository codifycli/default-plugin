import { Plan, StatefulParameter, StatefulParameterSetting } from '@codifycli/plugin-core';
import os from 'node:os';

import { MysqlConnection, canLogIn, connectForApply, findConnection, queryJson, runSql } from './mysql-client.js';
import { MysqlFlavor } from './mysql-family.js';
import type { MysqlFamilyConfig, MysqlUser } from './mysql-schema.js';
import { SYSTEM_ACCOUNTS, account, jsonArray, quoteIdent, quoteString } from './mysql-sql.js';
import { diffItems, withoutUndefined } from '../../utils/database-items.js';

export const DEFAULT_HOST = 'localhost';

interface AccountRow {
  databases: unknown;
  host: string;
  name: string;
}

/** Hosts a login over the local socket matches, so the password can be checked by logging in */
const SOCKET_HOSTS = new Set(['localhost', '%']);

const hostOf = (user: MysqlUser) => user.host ?? DEFAULT_HOST;
const sameUser = (a: MysqlUser, b: MysqlUser) => a.name === b.name && hostOf(a) === hostOf(b);

/**
 * An account read from the server, with the fields the config declares. Databases are the ones in the config the
 * account has privileges on. The password only when it is the right one.
 */
export function shapeMysqlUser(row: AccountRow, passwordMatches: boolean | undefined, desired?: MysqlUser): MysqlUser {
  const granted = jsonArray(row.databases);

  if (!desired) {
    return withoutUndefined({
      name: row.name,
      host: row.host === DEFAULT_HOST ? undefined : row.host,
      databases: granted.length > 0 ? granted.sort() : undefined,
    });
  }

  return withoutUndefined({
    name: row.name,
    host: desired.host === undefined ? undefined : row.host,
    password: desired.password !== undefined && passwordMatches ? desired.password : undefined,
    databases: desired.databases === undefined ? undefined : desired.databases.filter((d) => granted.includes(d)),
  });
}

export function createUserSql(user: MysqlUser): string[] {
  const target = account(user.name, hostOf(user));
  return [
    `CREATE USER IF NOT EXISTS ${target}${user.password === undefined ? '' : ` IDENTIFIED BY ${quoteString(user.password)}`};`,
    ...(user.databases ?? []).map((db) => `GRANT ALL PRIVILEGES ON ${quoteIdent(db)}.* TO ${target};`),
  ];
}

export function alterUserSql(desired: MysqlUser, current: MysqlUser): string[] {
  const target = account(desired.name, hostOf(desired));
  return [
    ...(desired.password !== undefined && desired.password !== current.password
      ? [`ALTER USER ${target} IDENTIFIED BY ${quoteString(desired.password)};`]
      : []),
    ...(desired.databases ?? [])
      .filter((db) => !current.databases?.includes(db))
      .map((db) => `GRANT ALL PRIVILEGES ON ${quoteIdent(db)}.* TO ${target};`),
  ];
}

/** User accounts and the databases they can use. Passwords are checked by logging in, never read back. */
export class MysqlUsersParameter extends StatefulParameter<MysqlFamilyConfig, MysqlUser[]> {
  constructor(private readonly flavor: MysqlFlavor) {
    super();
  }

  getSettings(): StatefulParameterSetting {
    return {
      type: 'array',
      key: ['name', 'host'],
    };
  }

  async refresh(desired: MysqlUser[] | null, config: Partial<MysqlFamilyConfig>): Promise<MysqlUser[] | null> {
    const connection = await findConnection(this.flavor, config);
    return connection ? this.read(connection, desired) : null;
  }

  async add(value: MysqlUser[], plan: Plan<MysqlFamilyConfig>): Promise<void> {
    // The server may not have been readable during the plan (stopped): compare with what it has now
    const connection = await connectForApply(this.flavor, target(plan));
    const current = (await this.read(connection, value)).filter((c) => value.some((v) => sameUser(v, c)));
    await this.apply(connection, value, current);
  }

  async modify(newValue: MysqlUser[], previousValue: MysqlUser[], plan: Plan<MysqlFamilyConfig>): Promise<void> {
    await this.apply(await connectForApply(this.flavor, target(plan)), newValue, previousValue);
  }

  async remove(value: MysqlUser[], plan: Plan<MysqlFamilyConfig>): Promise<void> {
    await this.apply(await connectForApply(this.flavor, target(plan)), [], value);
  }

  private async read(connection: MysqlConnection, desired: MysqlUser[] | null): Promise<MysqlUser[]> {
    // MariaDB's mysql.user is a view of mysql.global_priv, both have User and Host
    const rows = await queryJson<AccountRow[] | null>(connection, `SELECT COALESCE(JSON_ARRAYAGG(JSON_OBJECT(
      'name', u.User, 'host', u.Host,
      'databases', (SELECT JSON_ARRAYAGG(d.Db) FROM mysql.db d WHERE d.User = u.User AND d.Host = u.Host)
    )), JSON_ARRAY()) FROM mysql.user u;`) ?? [];

    const admin = os.userInfo().username;
    const accounts = rows.filter((row) => !SYSTEM_ACCOUNTS.has(row.name) && row.name !== admin);

    return Promise.all(accounts.map(async (row) => {
      const match = desired?.find((d) => d.name === row.name && hostOf(d) === row.host);
      // Accounts for other hosts can't log in from here: their password is taken as set
      const passwordMatches = match?.password === undefined
        ? undefined
        : SOCKET_HOSTS.has(row.host) ? await canLogIn(connection.installation, row.name, match.password) : true;
      return shapeMysqlUser(row, passwordMatches, match);
    }));
  }

  private async apply(connection: MysqlConnection, desired: MysqlUser[], current: MysqlUser[]): Promise<void> {
    const { create, remove, update } = diffItems(desired, current, sameUser);
    const statements = [
      ...create.flatMap((u) => createUserSql(u)),
      ...update.flatMap(({ current: c, desired: d }) => alterUserSql(d, c)),
      ...remove.map((u) => `DROP USER IF EXISTS ${account(u.name, hostOf(u))};`),
    ];

    if (statements.length > 0) {
      await runSql(connection, statements.join('\n'));
    }
  }
}

function target(plan: Plan<MysqlFamilyConfig>): Partial<MysqlFamilyConfig> {
  return plan.desiredConfig ?? plan.currentConfig ?? {};
}
