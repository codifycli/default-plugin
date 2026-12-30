import path from 'node:path';

/** DBeaver's list of connections in its default workspace */
export function dataSourcesFile(platform: NodeJS.Platform, home: string, xdgDataHome?: string): string {
  const data = platform === 'darwin'
    ? path.join(home, 'Library', 'DBeaverData')
    : path.join(xdgDataHome || path.join(home, '.local', 'share'), 'DBeaverData');
  return path.join(data, 'workspace6', 'General', '.dbeaver', 'data-sources.json');
}

export type DatabaseType = 'mysql' | 'postgresql';

export interface DbeaverConnection {
  database?: string;
  host?: string;
  name: string;
  port?: number;
  type: DatabaseType;
}

const DRIVERS: Record<DatabaseType, { driver: string; port: number; provider: string; scheme: string }> = {
  mysql: { driver: 'mysql8', port: 3306, provider: 'mysql', scheme: 'mysql' },
  postgresql: { driver: 'postgres-jdbc', port: 5432, provider: 'postgresql', scheme: 'postgresql' },
};

export const DEFAULT_PORTS: Record<DatabaseType, number> = { mysql: 3306, postgresql: 5432 };

interface DataSource {
  [key: string]: unknown;
  configuration?: Record<string, unknown>;
  driver?: unknown;
  name?: unknown;
  provider?: unknown;
}

export interface DataSourcesJson {
  [key: string]: unknown;
  connections?: Record<string, DataSource>;
}

export function parseDataSources(contents: string | undefined): DataSourcesJson {
  if (!contents) {
    return {};
  }

  try {
    const parsed = JSON.parse(contents) as unknown;
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed as DataSourcesJson : {};
  } catch {
    return {};
  }
}

/** A connection with its defaults filled in, to compare a config with what DBeaver has */
export function normalizeConnection(c: DbeaverConnection): Required<DbeaverConnection> {
  return {
    database: c.database ?? '',
    host: c.host ?? 'localhost',
    name: c.name,
    port: c.port ?? DEFAULT_PORTS[c.type],
    type: c.type,
  };
}

export function isConnectionEqual(a: DbeaverConnection, b: DbeaverConnection): boolean {
  return JSON.stringify(normalizeConnection(a)) === JSON.stringify(normalizeConnection(b));
}

/** A connection of data-sources.json in the shape of the config, or undefined for databases Codify doesn't manage */
function toConnection(source: DataSource | undefined): DbeaverConnection | undefined {
  const type = (Object.keys(DRIVERS) as DatabaseType[]).find((t) => DRIVERS[t].provider === source?.provider);
  if (!source || !type || typeof source.name !== 'string') {
    return undefined;
  }

  const config = source.configuration ?? {};
  const port = Number(config.port);
  const connection: DbeaverConnection = { name: source.name, type };
  if (typeof config.database === 'string' && config.database) connection.database = config.database;
  if (typeof config.host === 'string' && config.host) connection.host = config.host;
  if (Number.isInteger(port) && port > 0) connection.port = port;
  return connection;
}

/** The PostgreSQL and MySQL connections DBeaver has. Others are left out. */
export function readConnections(json: DataSourcesJson): DbeaverConnection[] {
  return Object.values(json.connections ?? {})
    .map((s) => toConnection(s))
    .filter((c): c is DbeaverConnection => c !== undefined);
}

/** The id Codify gives a connection in data-sources.json */
export function connectionId(c: DbeaverConnection): string {
  const slug = c.name.toLowerCase().replaceAll(/[^a-z\d]+/g, '-').replaceAll(/^-|-$/g, '') || 'connection';
  return `${DRIVERS[c.type].driver}-codify-${slug}`;
}

/**
 * Adds a connection (or replaces one with the same name). The password isn't saved: DBeaver asks for the user and
 * password the first time you connect and can keep them in its encrypted store.
 */
export function addConnection(json: DataSourcesJson, c: DbeaverConnection): DataSourcesJson {
  const n = normalizeConnection(c);
  const driver = DRIVERS[c.type];
  const connections = Object.fromEntries(Object.entries(json.connections ?? {}).filter(([, s]) => s?.name !== c.name));
  const configuration: Record<string, unknown> = {
    host: n.host,
    port: String(n.port),
    url: `jdbc:${driver.scheme}://${n.host}:${n.port}/${n.database}`,
    configurationType: 'MANUAL',
    type: 'dev',
    'auth-model': 'native',
  };
  if (n.database) {
    configuration.database = n.database;
  }

  connections[connectionId(c)] = {
    provider: driver.provider,
    driver: driver.driver,
    name: c.name,
    'save-password': false,
    configuration,
  };
  return { ...json, connections };
}

/**
 * Removes a connection that still has these settings. A changed connection is added again before the old one is
 * removed, so the new one (same name, other settings) stays.
 */
export function removeConnection(json: DataSourcesJson, c: DbeaverConnection): DataSourcesJson {
  const connections = Object.fromEntries(Object.entries(json.connections ?? {}).filter(([, s]) => {
    const current = toConnection(s);
    return !(current && current.name === c.name && isConnectionEqual(current, c));
  }));
  return { ...json, connections };
}
