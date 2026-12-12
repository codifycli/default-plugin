# php

PHP is the language behind WordPress, Laravel, Symfony, Drupal and a large share of the web. To work on a PHP project you need the PHP interpreter, a handful of extensions the frameworks rely on (mbstring, XML, cURL, intl, SQLite and so on) and Composer, the package manager every modern PHP project uses to install its dependencies.

This resource installs all three, puts Composer's global `vendor/bin` folder on your PATH, and installs the command line tools you list with `composer global require`, such as the Laravel installer.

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

PHP comes from your package manager, together with the extensions frameworks expect and the SQLite, MySQL and PostgreSQL drivers:

| Package manager | Packages |
|-----------------|----------|
| Homebrew (macOS) | `php` (the extensions are built in) |
| apt | `php-cli php-mbstring php-xml php-curl php-zip php-intl php-bcmath php-sqlite3 php-mysql php-pgsql` |
| dnf, yum | `php-cli php-mbstring php-xml php-pdo php-intl php-bcmath php-process php-mysqlnd php-pgsql` |
| pacman | `php php-sqlite php-pgsql` |

Arch ships most extensions switched off. Codify uncomments the `extension=` lines for `bcmath`, `iconv`, `mysqli`, `pdo_mysql`, `pdo_pgsql`, `pdo_sqlite`, `pgsql` and `sqlite3` in `/etc/php/php.ini`, so a new Laravel app runs on SQLite, MySQL or PostgreSQL.

Composer is installed with the same package manager. RHEL and its clones only have a composer package when EPEL is turned on, so when the install fails Codify downloads Composer's official installer, checks it against the signature Composer publishes and installs it to `/usr/local/bin/composer`.

Global tools are a step people often get stuck on: `composer global require laravel/installer` works, but `laravel` isn't found afterwards because Composer's global `vendor/bin` folder isn't on PATH. Codify asks Composer where that folder is (`composer global config bin-dir --absolute`, usually `~/.composer/vendor/bin` on macOS and `~/.config/composer/vendor/bin` on Linux) and adds it to your `.zshrc` or `.bashrc`:

```bash
export PATH="$PATH:$HOME/.composer/vendor/bin"
```

`globalPackages` is compared with `composer global show --direct` on every run. Adding a package installs it, removing one runs `composer global remove`. A version constraint can follow a colon (`laravel/installer:^5.0`). Tools you required globally by hand show up as well, so list them or leave them alone.

## Destroying

`codify destroy php` asks whether to remove single global packages or PHP itself. Removing PHP takes the PATH line out of your startup file, uninstalls Composer and then the PHP packages. Composer's global folder stays, with its cache and the tools in it.

## Notes

- The PHP version is the one your package manager ships. Homebrew always has the newest release. Ubuntu 22.04 ships PHP 8.1, which is too old for Laravel 11 and newer. Use Ubuntu 24.04, or manage PHP versions with [mise-tool](https://codifycli.com/resources/mise-tool) instead.
- Composer needs `unzip` on Linux to unpack packages, so the [unzip](https://codifycli.com/resources/unzip) resource is applied first.
- For an editor, [phpstorm](https://codifycli.com/resources/phpstorm) is JetBrains' PHP IDE. In [vscode](https://codifycli.com/resources/vscode), the Intelephense extension (`bmewburn.vscode-intelephense-client`) adds PHP code completion.
- Codify doesn't run `composer install` for your projects. Run it in the project folder after cloning.
