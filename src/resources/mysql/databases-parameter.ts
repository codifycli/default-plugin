import { Plan, StatefulParameter, StatefulParameterSetting } from '@codifycli/plugin-core';

import { MysqlConnection, connectForApply, findConnection, queryJson, runSql } from './mysql-client.js';
import { MysqlFlavor } from './mysql-family.js';
import type { MysqlDatabase, MysqlFamilyConfig } from './mysql-schema.js';
import { SYSTEM_DATABASES, quoteIdent } from './mysql-sql.js';
import { diffItems, pickDeclared, withoutUndefined } from '../../utils/database-items.js';

interface SchemaRow {
  charset: string;
  collation: string;
  name: string;
}

const sameDatabase = (a: MysqlDatabase, b: MysqlDatabase) => a.name === b.name;

/** A database read from the server, with the fields the config declares (only the name without a config) */
export function shapeMysqlDatabase(row: SchemaRow, desired?: MysqlDatabase): MysqlDatabase {
  if (!desired) {
    return { name: row.name };
  }

  return withoutUndefined({ ...pickDeclared<MysqlDatabase>(row, desired, ['charset', 'collation']), name: row.name });
}

export function createDatabaseSql(database: MysqlDatabase): string {
  return `CREATE DATABASE IF NOT EXISTS ${quoteIdent(database.name)}${characterSet(database)};`;
}

export function alterDatabaseSql(database: MysqlDatabase): null | string {
  const options = characterSet(database);
  return options ? `ALTER DATABASE ${quoteIdent(database.name)}${options};` : null;
}

function characterSet(database: MysqlDatabase): string {
  // Validated by the schema (letters, digits and _)
  return `${database.charset ? ` CHARACTER SET ${database.charset}` : ''}${database.collation ? ` COLLATE ${database.collation}` : ''}`;
}

/** Databases (schemas). Removing one drops it with everything in it. */
export class MysqlDatabasesParameter extends StatefulParameter<MysqlFamilyConfig, MysqlDatabase[]> {
  constructor(private readonly flavor: MysqlFlavor) {
    super();
  }

  getSettings(): StatefulParameterSetting {
    return {
      type: 'array',
      key: 'name',
    };
  }

  async refresh(desired: MysqlDatabase[] | null, config: Partial<MysqlFamilyConfig>): Promise<MysqlDatabase[] | null> {
    const connection = await findConnection(this.flavor, config);
    return connection ? this.read(connection, desired) : null;
  }

  async add(value: MysqlDatabase[], plan: Plan<MysqlFamilyConfig>): Promise<void> {
    // The server may not have been readable during the plan (stopped): compare with what it has now
    const connection = await connectForApply(this.flavor, target(plan));
    const current = (await this.read(connection, value)).filter((c) => value.some((v) => sameDatabase(v, c)));
    await this.apply(connection, value, current);
  }

  async modify(newValue: MysqlDatabase[], previousValue: MysqlDatabase[], plan: Plan<MysqlFamilyConfig>): Promise<void> {
    await this.apply(await connectForApply(this.flavor, target(plan)), newValue, previousValue);
  }

  async remove(value: MysqlDatabase[], plan: Plan<MysqlFamilyConfig>): Promise<void> {
    await this.apply(await connectForApply(this.flavor, target(plan)), [], value);
  }

  private async read(connection: MysqlConnection, desired: MysqlDatabase[] | null): Promise<MysqlDatabase[]> {
    const rows = await queryJson<null | SchemaRow[]>(connection, `SELECT COALESCE(JSON_ARRAYAGG(JSON_OBJECT('name', SCHEMA_NAME, 'charset', DEFAULT_CHARACTER_SET_NAME, 'collation', DEFAULT_COLLATION_NAME)), JSON_ARRAY()) FROM information_schema.SCHEMATA;`) ?? [];

    return rows
      .filter((row) => !SYSTEM_DATABASES.has(row.name))
      .map((row) => shapeMysqlDatabase(row, desired?.find((d) => d.name === row.name)));
  }

  private async apply(connection: MysqlConnection, desired: MysqlDatabase[], current: MysqlDatabase[]): Promise<void> {
    const { create, remove, update } = diffItems(desired, current, sameDatabase);
    const statements = [
      ...create.map((d) => createDatabaseSql(d)),
      ...update.map(({ desired: d }) => alterDatabaseSql(d)).filter((s): s is string => s !== null),
      ...remove.map((d) => `DROP DATABASE IF EXISTS ${quoteIdent(d.name)};`),
    ];

    if (statements.length > 0) {
      await runSql(connection, statements.join('\n'));
    }
  }
}

function target(plan: Plan<MysqlFamilyConfig>): Partial<MysqlFamilyConfig> {
  return plan.desiredConfig ?? plan.currentConfig ?? {};
}
