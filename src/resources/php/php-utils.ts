import { PackageManager } from '@codifycli/plugin-core';

/**
 * The packages that make up PHP on each package manager: the CLI plus the extensions Composer and frameworks like
 * Laravel and Symfony expect (mbstring, xml, curl, zip, intl, bcmath) and the SQLite, MySQL and PostgreSQL drivers.
 * Homebrew's php has them built in.
 */
export const PHP_PACKAGES: Partial<Record<PackageManager, string>> = {
  [PackageManager.BREW]: 'php',
  [PackageManager.APT]: 'php-cli php-mbstring php-xml php-curl php-zip php-intl php-bcmath php-sqlite3 php-mysql php-pgsql',
  [PackageManager.DNF]: 'php-cli php-mbstring php-xml php-pdo php-intl php-bcmath php-process php-mysqlnd php-pgsql',
  [PackageManager.YUM]: 'php-cli php-mbstring php-xml php-pdo php-intl php-bcmath php-process php-mysqlnd php-pgsql',
  [PackageManager.PACMAN]: 'php php-sqlite php-pgsql',
};

/**
 * Arch's php ships most extensions as shared modules that are commented out in /etc/php/php.ini. These are the ones
 * Composer projects need most (the database drivers, iconv, bcmath).
 */
export const ARCH_PHP_INI = '/etc/php/php.ini';
export const ARCH_EXTENSIONS = ['bcmath', 'iconv', 'mysqli', 'pdo_mysql', 'pdo_pgsql', 'pdo_sqlite', 'pgsql', 'sqlite3'];

/** Uncomments `;extension=<name>` lines in a php.ini. Lines that are already on, or not there, are left alone. */
export function enableIniExtensions(contents: string, extensions: string[]): string {
  let updated = contents;
  for (const extension of extensions) {
    const escaped = extension.replaceAll(/[$()*+.?[\\\]^{|}]/g, String.raw`\$&`);
    updated = updated.replace(new RegExp(`^;\\s*(extension\\s*=\\s*${escaped})\\s*$`, 'm'), '$1');
  }

  return updated;
}

/** The package name in a Composer requirement: "laravel/installer:^5.0" and "Laravel/Installer" are laravel/installer */
export function composerPackageName(requirement: string): string {
  return requirement.split(/[\s:=]/)[0].trim().toLowerCase();
}

/** The direct global requirements from `composer global show --direct --format=json` */
export function parseComposerShow(output: string): string[] {
  const start = output.indexOf('{');
  const end = output.lastIndexOf('}');
  if (start === -1 || end <= start) {
    return [];
  }

  try {
    const parsed = JSON.parse(output.slice(start, end + 1)) as { installed?: Array<{ name?: unknown }> };
    return (parsed.installed ?? [])
      .map((p) => p.name)
      .filter((name): name is string => typeof name === 'string');
  } catch {
    return [];
  }
}

/** The last non empty line that looks like an absolute path (Composer prints "Changed current directory to ..." first) */
export function parseBinDir(output: string): string | undefined {
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('/'))
    .at(-1);
}

/** The PATH line for Composer's global bin folder, written with $HOME so the startup file stays portable */
export function composerPathLine(binDir: string, home: string): string {
  const value = binDir.startsWith(`${home}/`) ? `$HOME${binDir.slice(home.length)}` : binDir;
  return `export PATH="$PATH:${value}"`;
}
