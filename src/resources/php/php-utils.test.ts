import { describe, expect, it } from 'vitest';

import {
  composerPackageName,
  composerPathLine,
  enableIniExtensions,
  parseBinDir,
  parseComposerShow,
} from './php-utils.js';

describe('php utils', () => {
  it('turns on commented extensions in php.ini and leaves the rest', () => {
    const ini = [
      ';extension=bcmath',
      ';extension=bz2',
      'extension=iconv',
      ';extension = pdo_sqlite',
      ';extension=sqlite3',
      '; extension=sqlite3 is needed by some apps',
    ].join('\n');

    expect(enableIniExtensions(ini, ['bcmath', 'iconv', 'pdo_sqlite', 'sqlite3', 'missing'])).toBe([
      'extension=bcmath',
      ';extension=bz2',
      'extension=iconv',
      'extension = pdo_sqlite',
      'extension=sqlite3',
      '; extension=sqlite3 is needed by some apps',
    ].join('\n'));
  });

  it('compares Composer requirements by package name', () => {
    expect(composerPackageName('laravel/installer:^5.0')).toBe('laravel/installer');
    expect(composerPackageName('Laravel/Installer')).toBe('laravel/installer');
    expect(composerPackageName('phpstan/phpstan')).toBe('phpstan/phpstan');
  });

  it('reads the global packages from composer global show', () => {
    const output = 'Changed current directory to /home/ada/.config/composer\n'
      + '{"installed":[{"name":"laravel/installer","direct-dependency":true,"version":"v5.12.0"},{"name":"friendsofphp/php-cs-fixer"}]}';
    expect(parseComposerShow(output)).toEqual(['laravel/installer', 'friendsofphp/php-cs-fixer']);
    expect(parseComposerShow('Composer could not find a composer.json file')).toEqual([]);
  });

  it('reads the global bin folder', () => {
    expect(parseBinDir('Changed current directory to /home/ada/.config/composer\n/home/ada/.config/composer/vendor/bin\n'))
      .toBe('/home/ada/.config/composer/vendor/bin');
    expect(parseBinDir('')).toBeUndefined();
  });

  it('writes the PATH line relative to $HOME', () => {
    expect(composerPathLine('/Users/ada/.composer/vendor/bin', '/Users/ada')).toBe('export PATH="$PATH:$HOME/.composer/vendor/bin"');
    expect(composerPathLine('/opt/composer/vendor/bin', '/Users/ada')).toBe('export PATH="$PATH:/opt/composer/vendor/bin"');
  });
});
