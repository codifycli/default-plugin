import { Plan, StatefulParameter, StatefulParameterSetting } from '@codifycli/plugin-core';

import { PostgresConnection, connectForApply, findConnection, queryJson, runSql } from './postgres-client.js';
import { quoteLiteral, normalizePostgresSetting } from './postgres-sql.js';
import type { PostgresConfig } from './postgres.js';
import { restartService, waitFor } from '../../utils/services.js';

type Settings = NonNullable<PostgresConfig['settings']>;

function target(plan: Plan<PostgresConfig>): Partial<PostgresConfig> {
  return plan.desiredConfig ?? plan.currentConfig ?? {};
}

/**
 * Server settings (postgresql.conf parameters) set with ALTER SYSTEM, which writes them to postgresql.auto.conf in the
 * data directory. Only the settings in the config are read and changed.
 */
export class PostgresSettingsParameter extends StatefulParameter<PostgresConfig, Settings> {
  getSettings(): StatefulParameterSetting {
    return {
      type: 'object',
      isEqual: (desired: Settings, current: Settings) => Object.keys({ ...desired, ...current }).every((key) =>
        desired?.[key] !== undefined && current?.[key] !== undefined
        && normalizePostgresSetting(desired[key]) === normalizePostgresSetting(current[key])),
    };
  }

  async refresh(desired: null | Settings, config: Partial<PostgresConfig>): Promise<null | Settings> {
    const conn = await findConnection(config);
    if (!conn) {
      return null;
    }

    if (!desired) {
      // Import: what was set with ALTER SYSTEM
      const set = await queryJson<Record<string, string>>(conn, "SELECT coalesce(json_object_agg(name, current_setting(name)), '{}') FROM pg_settings WHERE sourcefile LIKE '%postgresql.auto.conf' AND name <> 'port'");
      return Object.keys(set ?? {}).length > 0 ? set : null;
    }

    const keys = Object.keys(desired);
    const current = await queryJson<Record<string, string>>(conn, `SELECT coalesce(json_object_agg(name, current_setting(name)), '{}') FROM pg_settings WHERE name IN (${keys.map((k) => quoteLiteral(k)).join(', ')})`);

    return Object.fromEntries(keys
      .filter((key) => current?.[key] !== undefined)
      .map((key) => [key, normalizePostgresSetting(desired[key]) === normalizePostgresSetting(current[key]) ? desired[key] : current[key]]));
  }

  async add(value: Settings, plan: Plan<PostgresConfig>): Promise<void> {
    await this.apply(value, {}, plan);
  }

  async modify(newValue: Settings, previousValue: Settings, plan: Plan<PostgresConfig>): Promise<void> {
    await this.apply(newValue, previousValue, plan);
  }

  async remove(value: Settings, plan: Plan<PostgresConfig>): Promise<void> {
    await this.apply({}, value, plan);
  }

  private async apply(newValue: Settings, previousValue: Settings, plan: Plan<PostgresConfig>): Promise<void> {
    const conn = await connectForApply(target(plan));

    const statements = [
      ...Object.entries(newValue)
        .filter(([key, value]) => previousValue[key] === undefined || normalizePostgresSetting(previousValue[key]) !== normalizePostgresSetting(value))
        .map(([key, value]) => `ALTER SYSTEM SET ${key} = ${quoteLiteral(normalizePostgresSetting(value) === 'on' || normalizePostgresSetting(value) === 'off' ? normalizePostgresSetting(value) : String(value))};`),
      ...Object.keys(previousValue)
        .filter((key) => newValue[key] === undefined)
        .map((key) => `ALTER SYSTEM RESET ${key};`),
    ];

    if (statements.length === 0) {
      return;
    }

    await runSql(conn, [...statements, 'SELECT pg_reload_conf();'].join('\n'));
    await restartIfPending(conn);
  }
}

/** Settings like shared_buffers only change when the server restarts */
async function restartIfPending(conn: PostgresConnection): Promise<void> {
  const pending = await queryJson<string[]>(conn, "SELECT coalesce(json_agg(name), '[]') FROM pg_settings WHERE pending_restart");
  if (!pending || pending.length === 0) {
    return;
  }

  await restartPostgres(conn);
}

export async function restartPostgres(conn: PostgresConnection): Promise<void> {
  await restartService(conn.paths.service);
  await waitFor(async () => (await findConnection({ port: conn.port, version: conn.major })) !== null, `PostgreSQL ${conn.major}`);
}
