import { createHash, createHmac, pbkdf2Sync, timingSafeEqual } from 'node:crypto';

/** A name in SQL ("my db") */
export function quoteIdent(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

/** A string in SQL ('it''s'). standard_conforming_strings is on by default, so backslashes are plain characters. */
export function quoteLiteral(value: string): string {
  return `'${value.replaceAll("'", "''")}'`;
}

/**
 * Whether `password` is the password stored for a role in pg_authid.rolpassword: a SCRAM-SHA-256 verifier (the default
 * since PostgreSQL 14) or an md5 hash. Checked here because local connections often use trust or peer authentication,
 * so logging in would succeed with any password.
 */
export function verifyPostgresPassword(password: string, role: string, stored: null | string | undefined): boolean {
  if (!stored) {
    return false;
  }

  const scram = /^SCRAM-SHA-256\$(\d+):([^$]+)\$([^:]+):(.+)$/.exec(stored);
  if (scram) {
    const [, iterations, salt, storedKey] = scram;
    const salted = pbkdf2Sync(password.normalize('NFKC'), Buffer.from(salt, 'base64'), Number(iterations), 32, 'sha256');
    const clientKey = createHmac('sha256', salted).update('Client Key').digest();
    const computed = createHash('sha256').update(clientKey).digest();
    const expected = Buffer.from(storedKey, 'base64');
    return expected.length === computed.length && timingSafeEqual(expected, computed);
  }

  if (stored.startsWith('md5')) {
    return stored === `md5${createHash('md5').update(password + role).digest('hex')}`;
  }

  return stored === password;
}

/**
 * A setting value as `current_setting()` shows it: booleans as on/off, everything compared without case (units like
 * MB, enum values). `128MB` and `131072kB` aren't recognized as the same.
 */
export function normalizePostgresSetting(value: unknown): string {
  if (typeof value === 'boolean') {
    return value ? 'on' : 'off';
  }

  const text = String(value).trim().toLowerCase();
  if (['true', 'yes'].includes(text)) {
    return 'on';
  }

  if (['false', 'no'].includes(text)) {
    return 'off';
  }

  return text;
}

/** Settings managed by their own parameter, or that would stop Codify from connecting */
export const RESERVED_POSTGRES_SETTINGS = new Set(['port', 'unix_socket_directories']);

/** Databases every server has */
export const SYSTEM_DATABASES = new Set(['postgres', 'template0', 'template1']);

/** Login roles every server has */
export const SYSTEM_ROLES = new Set(['postgres']);

/** Extensions every database has */
export const DEFAULT_EXTENSIONS = new Set(['plpgsql']);

/** Package names for common extensions that aren't part of PostgreSQL, used in the error when one is missing */
export function extensionInstallHint(extension: string, major: string, layout: 'arch' | 'brew' | 'debian' | 'rpm'): string {
  const packages: Record<string, Record<typeof layout, string>> = {
    postgis: { arch: 'postgis', brew: 'postgis', debian: `postgresql-${major}-postgis-3`, rpm: `postgis35_${major}` },
    vector: { arch: 'pgvector', brew: 'pgvector', debian: `postgresql-${major}-pgvector`, rpm: `pgvector_${major}` },
  };

  const pkg = packages[extension]?.[layout];
  if (!pkg) {
    return `Check that the ${extension} extension is installed for PostgreSQL ${major}.`;
  }

  return layout === 'brew'
    ? `Install it first, for example with the homebrew resource: { "type": "homebrew", "formulae": ["${pkg}"] }.`
    : `Install it first, for example with the ${{ arch: 'pacman', debian: 'apt', rpm: 'dnf' }[layout]} resource: package ${pkg}.`;
}
