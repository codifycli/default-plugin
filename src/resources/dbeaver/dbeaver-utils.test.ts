import { describe, expect, it } from 'vitest';

import { addConnection, connectionId, dataSourcesFile, isConnectionEqual, parseDataSources, readConnections, removeConnection } from './dbeaver-utils.js';

describe('dataSourcesFile', () => {
  it('is in the default workspace', () => {
    expect(dataSourcesFile('darwin', '/Users/ada')).toBe('/Users/ada/Library/DBeaverData/workspace6/General/.dbeaver/data-sources.json');
    expect(dataSourcesFile('linux', '/home/ada')).toBe('/home/ada/.local/share/DBeaverData/workspace6/General/.dbeaver/data-sources.json');
    expect(dataSourcesFile('linux', '/home/ada', '/data')).toBe('/data/DBeaverData/workspace6/General/.dbeaver/data-sources.json');
  });
});

describe('connections', () => {
  const existing = parseDataSources(JSON.stringify({
    folders: {},
    connections: {
      'postgres-jdbc-19a9ccb2c0e-201a227bc74f6a48': {
        provider: 'postgresql',
        driver: 'postgres-jdbc',
        name: 'Prod',
        configuration: { host: 'db.example.com', port: '5432', database: 'appdb', url: 'jdbc:postgresql://db.example.com:5432/appdb' },
      },
      'oracle-1': { provider: 'oracle', name: 'Oracle', configuration: {} },
    },
  }));

  it('reads PostgreSQL and MySQL connections', () => {
    expect(readConnections(existing)).toEqual([{ database: 'appdb', host: 'db.example.com', name: 'Prod', port: 5432, type: 'postgresql' }]);
    expect(readConnections({})).toEqual([]);
  });

  it('adds a connection with a JDBC url, keeps the others and saves no password', () => {
    const added = addConnection(existing, { database: 'shop', name: 'Local MySQL', type: 'mysql' });
    expect(added.folders).toEqual({});
    expect(Object.keys(added.connections!)).toHaveLength(3);
    const c = added.connections![connectionId({ name: 'Local MySQL', type: 'mysql' })];
    expect(c).toMatchObject({ driver: 'mysql8', name: 'Local MySQL', provider: 'mysql', 'save-password': false });
    expect(c.configuration).toMatchObject({ database: 'shop', host: 'localhost', port: '3306', url: 'jdbc:mysql://localhost:3306/shop' });
    expect(readConnections(added)).toContainEqual({ database: 'shop', host: 'localhost', name: 'Local MySQL', port: 3306, type: 'mysql' });
  });

  it('replaces a connection with the same name', () => {
    const replaced = addConnection(existing, { name: 'Prod', port: 6543, type: 'postgresql' });
    expect(readConnections(replaced)).toEqual([{ host: 'localhost', name: 'Prod', port: 6543, type: 'postgresql' }]);
  });

  const prod = { database: 'appdb', host: 'db.example.com', name: 'Prod', port: 5432, type: 'postgresql' as const };

  it('removes a connection that still has the same settings', () => {
    expect(readConnections(removeConnection(existing, prod))).toEqual([]);
    expect(Object.keys(removeConnection(existing, prod).connections!)).toEqual(['oracle-1']);
  });

  it('keeps a connection that was changed before the old one is removed', () => {
    const changed = addConnection(existing, { ...prod, port: 6543 });
    expect(readConnections(removeConnection(changed, prod))).toEqual([{ ...prod, port: 6543 }]);
  });

  it('compares with the defaults filled in', () => {
    expect(isConnectionEqual({ name: 'A', type: 'postgresql' }, { host: 'localhost', name: 'A', port: 5432, type: 'postgresql' })).toBe(true);
    expect(isConnectionEqual({ name: 'A', type: 'postgresql' }, { name: 'A', port: 5433, type: 'postgresql' })).toBe(false);
  });

  it('makes ids from the name', () => {
    expect(connectionId({ name: 'Local Postgres!', type: 'postgresql' })).toBe('postgres-jdbc-codify-local-postgres');
  });
});
