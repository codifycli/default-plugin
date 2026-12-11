/** A name in MySQL / MariaDB (`my db`) */
export function quoteIdent(name: string): string {
  return `\`${name.replaceAll('`', '``')}\``;
}

/** A string in MySQL / MariaDB ('it\'s'). Backslashes are escape characters unless NO_BACKSLASH_ESCAPES is set. */
export function quoteString(value: string): string {
  return `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'")}'`;
}

/** 'name'@'host' */
export function account(name: string, host: string): string {
  return `${quoteString(name)}@${quoteString(host)}`;
}

/**
 * An option file with the credentials of one connection ([client] section), given to the client with
 * --defaults-extra-file so the password isn't on the command line.
 */
export function clientOptionFile(options: { password?: string; user?: string }): string {
  const lines = ['[client]'];
  if (options.user !== undefined) {
    lines.push(`user=${quoteOptionValue(options.user)}`);
  }

  if (options.password !== undefined) {
    lines.push(`password=${quoteOptionValue(options.password)}`);
  }

  return `${lines.join('\n')}\n`;
}

/**
 * A quoted option file value. Option files understand \\ and \n escapes but not escaped quotes, so the value is put
 * in the quotes it doesn't contain.
 */
export function quoteOptionValue(value: string): string {
  const escaped = value.replaceAll('\\', '\\\\').replaceAll('\n', '\\n');
  if (!value.includes('"')) {
    return `"${escaped}"`;
  }

  if (!value.includes("'")) {
    return `'${escaped}'`;
  }

  throw new Error('Passwords with both single and double quotes can\'t be given to the MySQL client. Remove one kind of quote.');
}

export type ServerSettingValue = boolean | number | string;

/** The option file Codify writes for the server: the port and the settings in a [mysqld] section */
export function serverOptionFile(port: number | undefined, settings: Record<string, ServerSettingValue>, resource: string): string {
  const lines = [
    `# Written by Codify (the ${resource} resource). Changes here are overwritten by the next apply.`,
    '[mysqld]',
  ];

  if (port !== undefined) {
    lines.push(`port = ${port}`);
  }

  for (const [key, value] of Object.entries(settings)) {
    lines.push(`${key} = ${formatSettingValue(value)}`);
  }

  return `${lines.join('\n')}\n`;
}

export function formatSettingValue(value: ServerSettingValue): string {
  if (typeof value === 'boolean') {
    return value ? 'ON' : 'OFF';
  }

  return String(value);
}

/** The [mysqld] options of an option file (later values win, dashes and underscores are the same) */
export function parseServerOptionFile(contents: string): Record<string, string> {
  const result: Record<string, string> = {};
  let inServer = false;

  for (const raw of contents.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) {
      continue;
    }

    const section = /^\[([^\]]+)]$/.exec(line);
    if (section) {
      inServer = section[1].trim().toLowerCase() === 'mysqld';
      continue;
    }

    if (!inServer) {
      continue;
    }

    const eq = line.indexOf('=');
    const key = (eq === -1 ? line : line.slice(0, eq)).trim();
    const value = eq === -1 ? 'ON' : line.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1');
    result[normalizeOptionName(key)] = value;
  }

  return result;
}

export function normalizeOptionName(name: string): string {
  return name.trim().toLowerCase().replaceAll('-', '_');
}

/** Values compared like the server reads them: ON/TRUE/1 are the same, case doesn't matter */
export function normalizeSettingValue(value: unknown): string {
  const text = (typeof value === 'boolean' ? (value ? 'on' : 'off') : String(value)).trim().toLowerCase();
  if (['true', 'on'].includes(text)) {
    return 'on';
  }

  if (['false', 'off'].includes(text)) {
    return 'off';
  }

  return text;
}

/** Version in the output of `mysql --version` / `mariadb --version` */
export function parseClientVersion(output: string): string | undefined {
  // mariadb from 11.4.2-MariaDB, client 15.2 / mysql  Ver 15.1 Distrib 10.6.18-MariaDB / mysql  Ver 8.4.3 for macos
  const match = /(?:from|Distrib)\s+(\d+\.\d+\.\d+)/.exec(output) ?? /Ver\s+(\d+\.\d+\.\d+)/.exec(output);
  return match?.[1];
}

/** The version of a formula from its name: mysql@8.4 -> 8.4, mysql -> undefined */
export function formulaVersion(formula: string): string | undefined {
  return formula.split('@')[1];
}

/** Whether an installed version (8.4.3) is the one asked for (8.4, 8, 8.4.3) */
export function versionMatches(desired: string, installed: string): boolean {
  return installed === desired || installed.startsWith(`${desired}.`);
}

/** Accounts every server has, and the ones distributions add for maintenance */
export const SYSTEM_ACCOUNTS = new Set([
  '', 'root', 'mysql', 'mysql.sys', 'mysql.session', 'mysql.infoschema', 'mariadb.sys', 'debian-sys-maint', 'PUBLIC',
]);

export const SYSTEM_DATABASES = new Set(['mysql', 'information_schema', 'performance_schema', 'sys']);

/** MariaDB returns nested JSON as a string */
export function jsonArray(value: unknown): string[] {
  if (typeof value === 'string') {
    try {
      return jsonArray(JSON.parse(value));
    } catch {
      return [];
    }
  }

  return Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string') : [];
}
