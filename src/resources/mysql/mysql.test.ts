import { PackageManager } from '@codifycli/plugin-core';
import { describe, expect, it } from 'vitest';

import { alterDatabaseSql, createDatabaseSql, shapeMysqlDatabase } from './databases-parameter.js';
import { shapeSettings } from './mysql-family-resource.js';
import { MARIADB, MYSQL, isStockBrewMyCnf, linuxPackageManager, linuxServiceName, optionFilePath, parseBrewFormulae, parseDpkgServerPackages, pickFormula } from './mysql-family.js';
import { adminCandidates } from './mysql-client.js';
import {
  account,
  clientOptionFile,
  jsonArray,
  normalizeSettingValue,
  parseClientVersion,
  parseServerOptionFile,
  quoteIdent,
  quoteOptionValue,
  quoteString,
  serverOptionFile,
  versionMatches,
} from './mysql-sql.js';
import { alterUserSql, createUserSql, shapeMysqlUser } from './users-parameter.js';
import { schema } from './mysql.js';

describe('mysql SQL helpers', () => {
  it('quotes names and strings', () => {
    expect(quoteIdent('my`db')).toBe('`my``db`');
    expect(quoteString(String.raw`it's a \ test`)).toBe(String.raw`'it\'s a \\ test'`);
    expect(account('app', '%')).toBe(`'app'@'%'`);
  });

  it('writes client option files without escaped quotes', () => {
    expect(clientOptionFile({ password: 'p"w', user: 'root' })).toBe(`[client]\nuser="root"\npassword='p"w'\n`);
    expect(quoteOptionValue(String.raw`a\b`)).toBe(String.raw`"a\\b"`);
    expect(() => quoteOptionValue(`a'b"c`)).toThrow();
  });

  it('writes and reads the server option file', () => {
    const file = serverOptionFile(3307, { max_connections: 500, skip_name_resolve: true }, 'mysql');
    expect(file).toContain('[mysqld]\nport = 3307\nmax_connections = 500\nskip_name_resolve = ON\n');
    expect(parseServerOptionFile(file)).toEqual({ max_connections: '500', port: '3307', skip_name_resolve: 'ON' });
    expect(parseServerOptionFile('[client]\nport=1\n[mysqld]\nmax-connections = "20"\nskip-networking\n'))
      .toEqual({ max_connections: '20', skip_networking: 'ON' });
  });

  it('compares setting values like the server reads them', () => {
    expect(normalizeSettingValue(true)).toBe(normalizeSettingValue('ON'));
    expect(normalizeSettingValue('off')).toBe(normalizeSettingValue(false));
    expect(normalizeSettingValue(500)).toBe('500');
  });

  it('keys settings like the config declares them', () => {
    expect(shapeSettings({ max_connections: '500', port: '3307', sql_mode: 'ANSI' }, { 'max-connections': 500 }))
      .toEqual({ 'max-connections': 500, sql_mode: 'ANSI' });
    expect(shapeSettings({ max_connections: '100' }, { max_connections: 500 })).toEqual({ max_connections: '100' });
  });

  it('reads client versions', () => {
    expect(parseClientVersion('mysql  Ver 8.4.3 for macos14.4 on arm64 (Homebrew)')).toBe('8.4.3');
    expect(parseClientVersion('mariadb from 11.4.2-MariaDB, client 15.2 for Linux (x86_64)')).toBe('11.4.2');
    expect(parseClientVersion('mysql  Ver 15.1 Distrib 10.6.18-MariaDB, for debian-linux-gnu')).toBe('10.6.18');
    expect(versionMatches('8.4', '8.4.3')).toBe(true);
    expect(versionMatches('8', '8.4.3')).toBe(true);
    expect(versionMatches('8.4', '8.40.1')).toBe(false);
  });

  it('reads nested JSON that MariaDB returns as text', () => {
    expect(jsonArray('["a","b"]')).toEqual(['a', 'b']);
    expect(jsonArray(['a'])).toEqual(['a']);
    expect(jsonArray(null)).toEqual([]);
  });
});

describe('mysql install helpers', () => {
  it('recognizes the my.cnf Homebrew leaves after an uninstall', () => {
    const dir = '/opt/homebrew/etc/my.cnf.d';
    const mysql = '# Default Homebrew MySQL server config\n[mysqld]\n# Only allow connections from localhost\nbind-address = 127.0.0.1\nmysqlx-bind-address = 127.0.0.1\n';
    const mariadb = '#\n# This group is read both by the client and the server\n#\n[client-server]\n\n#\n# include *.cnf from the config directory\n#\n!includedir /opt/homebrew/etc/my.cnf.d\n';

    expect(isStockBrewMyCnf(mysql, dir)).toBe(true);
    expect(isStockBrewMyCnf(`${mysql}!includedir ${dir}\n`, dir)).toBe(true);
    expect(isStockBrewMyCnf(mariadb, dir)).toBe(true);
    expect(isStockBrewMyCnf(`${mysql}max_connections = 500\n`, dir)).toBe(false);
    expect(isStockBrewMyCnf(`${mysql}!includedir /somewhere/else\n`, dir)).toBe(false);
  });

  it('finds the formulae of each flavor', () => {
    const list = 'mysql@8.4\nmysql\nmariadb@11.8\nmysql-client\npgcli';
    expect(parseBrewFormulae(list, MYSQL)).toEqual(['mysql@8.4', 'mysql']);
    expect(parseBrewFormulae(list, MARIADB)).toEqual(['mariadb@11.8']);
  });

  it('picks the formula of a version', () => {
    expect(pickFormula(['mysql@8.4', 'mysql'], '8.4')).toBe('mysql@8.4');
    expect(pickFormula(['mysql@8.4', 'mysql'], '8.4.3')).toBe('mysql@8.4');
    expect(pickFormula(['mysql@8.4', 'mysql'])).toBe('mysql');
    expect(pickFormula(['mysql@8.4'])).toBe('mysql@8.4');
    expect(pickFormula([])).toBeUndefined();
  });

  it('finds installed server packages', () => {
    const output = 'ii  mysql-server\nii  mysql-server-8.0\nii  mysql-server-core-8.0\nun  mysql-server-5.7\nii  mysql-client';
    expect(parseDpkgServerPackages(output, MYSQL)).toEqual(['mysql-server', 'mysql-server-8.0', 'mysql-server-core-8.0']);
  });

  it('knows each layout', () => {
    expect(optionFilePath(MYSQL, 'debian')).toBe('/etc/mysql/mysql.conf.d/99-codify.cnf');
    expect(optionFilePath(MARIADB, 'debian')).toBe('/etc/mysql/mariadb.conf.d/99-codify.cnf');
    expect(optionFilePath(MYSQL, 'brew', '/opt/homebrew')).toBe('/opt/homebrew/etc/my.cnf.d/codify.cnf');
    expect(linuxServiceName(MYSQL, 'debian')).toBe('mysql');
    expect(linuxServiceName(MYSQL, 'rpm')).toBe('mysqld');
    expect(linuxServiceName(MARIADB, 'rpm')).toBe('mariadb');
    expect(optionFilePath(MARIADB, 'arch')).toBe('/etc/my.cnf.d/99-codify.cnf');
    expect(linuxServiceName(MARIADB, 'arch')).toBe('mariadb');
    expect(linuxPackageManager('arch')).toBe(PackageManager.PACMAN);
    expect(linuxPackageManager('rpm')).toBe(PackageManager.DNF);
  });

  it('logs in as root on Homebrew MySQL, else as the current user', () => {
    const brewMysql = { flavor: MYSQL, layout: 'brew' } as Parameters<typeof adminCandidates>[0];
    const linux = { flavor: MYSQL, layout: 'debian' } as Parameters<typeof adminCandidates>[0];
    expect(adminCandidates(brewMysql)).toEqual([{ user: 'root' }]);
    expect(adminCandidates(brewMysql, 'pw')).toEqual([{ user: 'root' }, { password: 'pw', user: 'root' }]);
    expect(adminCandidates(linux)).toEqual([{}]);
  });
});

describe('mysql users and databases', () => {
  it('returns only the fields the config declares', () => {
    const row = { databases: '["app","other"]', host: 'localhost', name: 'app' };
    expect(shapeMysqlUser(row, undefined, { name: 'app' })).toEqual({ name: 'app' });
    expect(shapeMysqlUser(row, true, { name: 'app', password: 'pw', databases: ['app', 'missing'] }))
      .toEqual({ name: 'app', password: 'pw', databases: ['app'] });
    expect(shapeMysqlUser(row, false, { name: 'app', password: 'pw' })).toEqual({ name: 'app' });
    expect(shapeMysqlUser({ ...row, host: '%' }, undefined)).toEqual({ name: 'app', host: '%', databases: ['app', 'other'] });
  });

  it('builds user statements', () => {
    expect(createUserSql({ name: 'app', password: 'pw', databases: ['app'] })).toEqual([
      `CREATE USER IF NOT EXISTS 'app'@'localhost' IDENTIFIED BY 'pw';`,
      "GRANT ALL PRIVILEGES ON `app`.* TO 'app'@'localhost';",
    ]);
    expect(alterUserSql({ name: 'app', host: '%', databases: ['a', 'b'] }, { name: 'app', host: '%', databases: ['a'] }))
      .toEqual(["GRANT ALL PRIVILEGES ON `b`.* TO 'app'@'%';"]);
  });

  it('builds database statements', () => {
    const row = { charset: 'utf8mb4', collation: 'utf8mb4_0900_ai_ci', name: 'app' };
    expect(shapeMysqlDatabase(row, { name: 'app', charset: 'utf8mb4' })).toEqual({ name: 'app', charset: 'utf8mb4' });
    expect(shapeMysqlDatabase(row)).toEqual({ name: 'app' });
    expect(createDatabaseSql({ name: 'app', charset: 'utf8mb4' })).toBe('CREATE DATABASE IF NOT EXISTS `app` CHARACTER SET utf8mb4;');
    expect(alterDatabaseSql({ name: 'app' })).toBeNull();
  });
});

describe('mysql schema', () => {
  it('rejects options Codify manages', () => {
    expect(schema.safeParse({ settings: { port: 3307 } }).success).toBe(false);
    expect(schema.safeParse({ settings: { datadir: '/tmp' } }).success).toBe(false);
    expect(schema.safeParse({ settings: { 'max-connections': 500 } }).success).toBe(true);
  });

  it('rejects SQL in character sets', () => {
    expect(schema.safeParse({ databases: [{ name: 'app', charset: 'utf8; DROP' }] }).success).toBe(false);
  });
});
