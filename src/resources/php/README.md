# php

PHP powers WordPress, Laravel, Symfony, Drupal and a large share of the web. Working on a PHP project requires the PHP interpreter, a handful of extensions used by the frameworks (mbstring, XML, cURL, intl, SQLite and so on) and Composer, the package manager used by all modern PHP projects to install their dependencies.

This resource installs all three, adds Composer's global `vendor/bin` folder to your PATH, and installs command line tools that you list with `composer global require` (e.g. the Laravel installer).

## How it works

```json
[
  {
    "type": "php",
    "composer": true,
    "globalPackages": ["laravel/installer", "phpstan/phpstan"]
  }
]
```

Install PHP from your package manager along with the extensions frameworks expect and the SQLite, MySQL and PostgreSQL drivers:

| Package manager | Packages |
|-----------------|----------|
| Homebrew (macOS) | `php` (the extensions are built in) |
| apt | `php-cli php-mbstring php-xml php-curl php-zip php-intl php-bcmath php-sqlite3 php-mysql php-pgsql` |
| dnf, yum | `php-cli php-mbstring php-xml php-pdo php-intl php-bcmath php-process php-mysqlnd php-pgsql` |
| pacman | `php php-sqlite php-pgsql` |

On Arch, most extensions are switched off by default. Codify uncomments the `extension=` lines for `bcmath`, `iconv`, `mysqli`, `pdo_mysql`, `pdo_pgsql`, `pdo_sqlite`, `pgsql` and `sqlite3` in `/etc/php/php.ini`. This means that a new Laravel app can use SQLite, MySQL or PostgreSQL.

Composer is installed with the same package manager. On RHEL and its clones, a composer package is only available when EPEL is turned on, so when the install fails, Codify downloads Composer's official installer, checks it against the signature Composer publishes and installs it to `/usr/local/bin/composer`.

People often get stuck with global tools: `composer global require laravel/installer` works but `laravel` isn't found because Composer's global `vendor/bin` folder isn't on PATH. Codify asks Composer where that folder is (`composer global config bin-dir --absolute`, usually `~/.composer/vendor/bin` on macOS and `~/.config/composer/vendor/bin` on Linux) and adds it to your `.zshrc` or `.bashrc`:

```bash
export PATH="$PATH:$HOME/.composer/vendor/bin"
```

On each run, `globalPackages` is compared with `composer global show --direct`. Adding a package installs it, and removing a package runs `composer global remove`. You can specify a version constraint after a colon (e.g. `laravel/installer:^5.0`). Any tools you required globally by hand will also show up, so you can either list them or leave them alone.

## Destroying

`codify destroy php` asks if you want to remove single global packages, or PHP itself. If you remove PHP, Codify removes the PATH line from your startup file, uninstalls Composer, and then uninstalls the PHP packages. It leaves Composer's global folder, including the cache and any tools in it.

## Notes

- The PHP version is the one your package manager ships. Homebrew always has the newest release. Ubuntu 22.04 ships PHP 8.1, which is too old for Laravel 11 and newer. Use Ubuntu 24.04, or manage PHP versions with [mise-tool](https://codifycli.com/resources/mise-tool) instead.
- Composer needs `unzip` on Linux to unpack packages, so the [unzip](https://codifycli.com/resources/unzip) resource is applied first.
- For an editor, [phpstorm](https://codifycli.com/resources/phpstorm) is JetBrains' PHP IDE. In [vscode](https://codifycli.com/resources/vscode), the Intelephense extension (`bmewburn.vscode-intelephense-client`) adds PHP code completion.
- Codify doesn't run `composer install` for your projects. Run it in the project folder after cloning.
