import { describe, expect, it } from 'vitest';

import { shapeDatabase } from './databases-parameter.js';
import { parseBrewMajors, parseMajorDirectories, parsePacmanPostgresMajor, pgdgRepoRpmUrl, pickMajor, postgresPaths } from './postgres-install.js';
import { extensionInstallHint, normalizePostgresSetting, quoteIdent, quoteLiteral, verifyPostgresPassword } from './postgres-sql.js';
import { alterRoleSql, createRoleSql, shapeUser } from './users-parameter.js';
import { schema } from './postgres.js';

// Made with Python's hashlib (PBKDF2-HMAC-SHA256, 4096 iterations), like PostgreSQL stores passwords
const SCRAM = 'SCRAM-SHA-256$4096:Y29kaWZ5LXNhbHQtMTIzNA==$vbxJ5fJX2Sn/AbJq2myN0YmAHQPLOh6wb1AJt54lqJk=:pgizTw38s4c0L2pnmcRUpQiJSK6vKqFqrMLz2nFCLAw=';

describe('postgres SQL helpers', () => {
  it('quotes names and strings', () => {
    expect(quoteIdent('my "db"')).toBe('"my ""db"""');
    expect(quoteLiteral("it's")).toBe("'it''s'");
    expect(quoteLiteral(String.raw`back\slash`)).toBe(String.raw`'back\slash'`);
  });

  it('checks passwords against SCRAM verifiers', () => {
    expect(verifyPostgresPassword('correct horse', 'app', SCRAM)).toBe(true);
    expect(verifyPostgresPassword('wrong horse', 'app', SCRAM)).toBe(false);
  });

  it('checks passwords against md5 hashes', () => {
    expect(verifyPostgresPassword('secret', 'app', 'md56a422f785c9e20873908ce25d1736ae2')).toBe(true);
    expect(verifyPostgresPassword('secret', 'other', 'md56a422f785c9e20873908ce25d1736ae2')).toBe(false);
  });

  it('treats a role without a password as not matching', () => {
    expect(verifyPostgresPassword('secret', 'app', null)).toBe(false);
  });

  it('compares settings like current_setting() shows them', () => {
    expect(normalizePostgresSetting(true)).toBe('on');
    expect(normalizePostgresSetting('Off')).toBe('off');
    expect(normalizePostgresSetting(200)).toBe('200');
    expect(normalizePostgresSetting('128MB')).toBe(normalizePostgresSetting('128mb'));
  });

  it('names the package of missing extensions', () => {
    expect(extensionInstallHint('vector', '18', 'debian')).toContain('postgresql-18-pgvector');
    expect(extensionInstallHint('vector', '18', 'brew')).toContain('pgvector');
    expect(extensionInstallHint('postgis', '17', 'rpm')).toContain('postgis35_17');
    expect(extensionInstallHint('vector', '18', 'arch')).toContain('pacman resource: package pgvector');
    expect(extensionInstallHint('timescaledb', '17', 'rpm')).toContain('timescaledb');
  });
});

describe('postgres install helpers', () => {
  it('finds installed majors', () => {
    expect(parseBrewMajors('git\npostgresql@16\npostgresql@17\r\nnode\npostgresql')).toEqual(['17', '16']);
    expect(parseMajorDirectories(['pgsql-16', 'pgsql-18', 'pgsql', 'bin'], /^pgsql-(\d+)$/)).toEqual(['18', '16']);
    expect(parseMajorDirectories(['9', '17'], /^(\d+)$/)).toEqual(['17', '9']);
  });

  it('manages the version in the config when installed, else the newest', () => {
    expect(pickMajor(['18', '17'], '17')).toBe('17');
    expect(pickMajor(['18', '17'], '16')).toBe('18');
    expect(pickMajor(['18'])).toBe('18');
    expect(pickMajor([], '18')).toBeUndefined();
  });

  it('knows where each layout puts things', () => {
    expect(postgresPaths('brew', '17', '/opt/homebrew')).toEqual({
      bin: '/opt/homebrew/opt/postgresql@17/bin',
      data: '/opt/homebrew/var/postgresql@17',
      service: { brew: 'postgresql@17' },
      socketDir: '/tmp',
    });
    expect(postgresPaths('debian', '18').service).toEqual({ systemd: 'postgresql@18-main' });
    expect(postgresPaths('arch', '18')).toEqual({
      bin: '/usr/bin', data: '/var/lib/postgres/data', service: { systemd: 'postgresql' }, socketDir: '/run/postgresql',
    });
    expect(postgresPaths('rpm', '18').bin).toBe('/usr/pgsql-18/bin');
  });

  it('builds the PGDG repository package URL', () => {
    expect(pgdgRepoRpmUrl(true, '42', 'x86_64'))
      .toBe('https://download.postgresql.org/pub/repos/yum/reporpms/F-42-x86_64/pgdg-fedora-repo-latest.noarch.rpm');
    expect(pgdgRepoRpmUrl(false, '9.4', 'aarch64'))
      .toBe('https://download.postgresql.org/pub/repos/yum/reporpms/EL-9-aarch64/pgdg-redhat-repo-latest.noarch.rpm');
  });
});

describe('postgres users', () => {
  const row = { createdb: true, hash: SCRAM, name: 'app', superuser: false };

  it('returns only the fields the config declares', () => {
    expect(shapeUser(row, { name: 'app' })).toEqual({ name: 'app' });
    expect(shapeUser(row, { name: 'app', createdb: true, password: 'correct horse' }))
      .toEqual({ name: 'app', createdb: true, password: 'correct horse' });
  });

  it('leaves out a password that does not match, so it is changed', () => {
    expect(shapeUser(row, { name: 'app', password: 'new' })).toEqual({ name: 'app' });
  });

  it('imports roles without their password', () => {
    expect(shapeUser(row)).toEqual({ name: 'app', createdb: true });
  });

  it('builds CREATE and ALTER ROLE', () => {
    expect(createRoleSql({ name: 'app', createdb: true, password: "pa'ss" }))
      .toBe(`CREATE ROLE "app" LOGIN CREATEDB PASSWORD 'pa''ss';`);
    expect(alterRoleSql({ name: 'app', superuser: false, password: 'new' }, { name: 'app', superuser: true }))
      .toBe(`ALTER ROLE "app" NOSUPERUSER PASSWORD 'new';`);
    expect(alterRoleSql({ name: 'app', createdb: true }, { name: 'app', createdb: true })).toBeNull();
  });
});

describe('postgres databases', () => {
  const row = { name: 'app', owner: 'app_owner' };

  it('returns only the fields the config declares', () => {
    expect(shapeDatabase(row, undefined, 'kevin', { name: 'app' })).toEqual({ name: 'app' });
    expect(shapeDatabase(row, ['pg_trgm'], 'kevin', { name: 'app', owner: 'app_owner', extensions: ['vector', 'pg_trgm'] }))
      .toEqual({ name: 'app', owner: 'app_owner', extensions: ['pg_trgm'] });
  });

  it('imports the owner only when it is not the superuser', () => {
    expect(shapeDatabase(row, [], 'kevin')).toEqual({ name: 'app', owner: 'app_owner' });
    expect(shapeDatabase({ name: 'app', owner: 'kevin' }, ['vector'], 'kevin')).toEqual({ name: 'app', extensions: ['vector'] });
  });
});

describe('postgres schema', () => {
  it('rejects the port in settings', () => {
    expect(schema.safeParse({ settings: { port: 5433 } }).success).toBe(false);
    expect(schema.safeParse({ settings: { max_connections: 200, 'pg_stat_statements.track': 'all' } }).success).toBe(true);
  });

  it('only takes major versions', () => {
    expect(schema.safeParse({ version: '17' }).success).toBe(true);
    expect(schema.safeParse({ version: '17.2' }).success).toBe(false);
  });

  it('reads the major of Arch\'s postgresql package', () => {
    expect(parsePacmanPostgresMajor('postgresql 18.1-1\n')).toBe('18');
    expect(parsePacmanPostgresMajor('Repository      : extra\nName            : postgresql\nVersion         : 17.6-2\n')).toBe('17');
    expect(parsePacmanPostgresMajor('error: package \'postgresql\' was not found')).toBeUndefined();
  });
});
