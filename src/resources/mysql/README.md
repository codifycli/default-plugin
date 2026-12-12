# mysql

[MySQL](https://www.mysql.com) is one of the most used open source relational databases. Apps keep their data in its tables and query it with SQL. WordPress, Laravel and many Rails and Django apps run on it, so developers often keep a local server that matches production.

This resource installs the MySQL server, keeps it running in the background, and creates the databases and users you list. It can also set the root password, the port and server options. [mariadb](https://codifycli.com/resources/mariadb) is the same thing for MariaDB, the fork of MySQL.

## How it works

On macOS, Codify installs Homebrew's `mysql` formula, or `mysql@<version>` when you set `version` (8.4 and 9.7 are the long term support releases), and adds its `bin` folder to your PATH since versioned formulae aren't linked. Homebrew creates the data directory with a root account that has no password.

On Ubuntu Codify installs `mysql-server`, on Fedora `community-mysql-server` and on RHEL, Rocky and Alma `mysql-server`. You get the version your distribution packages and `version` is ignored. Debian isn't supported: it has no MySQL packages, and its `default-mysql-server` installs MariaDB. Neither is Arch, where MySQL is only in the AUR: use [mariadb](https://codifycli.com/resources/mariadb), or install MySQL with the [aur](https://codifycli.com/resources/aur) resource. On Linux Codify also creates an account named after your user that logs in over the local socket without a password and has every privilege, so you can run `mysql` without `sudo`. Codify uses it to read and change the server.

```json
[
  {
    "type": "mysql",
    "rootPassword": "${{ secrets.user.MYSQL_ROOT_PASSWORD }}",
    "databases": [
      { "name": "app_development", "charset": "utf8mb4" }
    ],
    "users": [
      { "name": "app", "password": "${{ secrets.user.MYSQL_APP_PASSWORD }}", "databases": ["app_development"] }
    ],
    "settings": { "max_connections": 500 }
  }
]
```

- **users** get `GRANT ALL PRIVILEGES` on each database in their `databases`. Taking a database off the list doesn't revoke the grant. `host` defaults to `localhost`; use `%` for an account that connects over the network. Codify checks a password by logging in with it, so it notices when one was changed by hand. Accounts you didn't list stay as they are.
- **rootPassword** sets the password of `root@localhost`. On Ubuntu, root normally logs in over the socket as the root user (`sudo mysql`). Setting a password replaces that, so use `sudo mysql -u root -p` afterwards.
- **port** and **settings** go into an option file only Codify writes, then the server restarts: `$(brew --prefix)/etc/my.cnf.d/codify.cnf` on macOS (Codify adds an `!includedir` line to `my.cnf` so it's read), `/etc/mysql/mysql.conf.d/99-codify.cnf` on Ubuntu and `/etc/my.cnf.d/99-codify.cnf` on Fedora and RHEL. Options you remove from the config are removed from the file.
- **autoStart** (on by default) starts the server with the computer: `brew services` on macOS, systemd on Linux. With it off, the server only runs after Codify starts it to make a change, until the next restart. While it is stopped, a plan lists the databases and users as changes. Applying it is safe: Codify checks again and skips what exists.

MySQL and MariaDB can't be installed together. They provide the same `mysqld` server and use the same data directory, so Codify stops with an error when the other one is installed.

## Destroying

`codify destroy mysql` asks which databases and users to drop, or whether to remove MySQL itself. Dropping a database deletes its data. Removing MySQL stops the server, uninstalls it and **deletes its data directory** (`$(brew --prefix)/var/mysql` on macOS, `/var/lib/mysql` on Linux), every database in it included.

On macOS, Homebrew keeps `$(brew --prefix)/etc/my.cnf` after an uninstall. Codify deletes it when it still holds only the defaults the formula wrote, so installing MariaDB later doesn't read MySQL's settings. A my.cnf you edited stays.

## Notes

- Codify doesn't move a server to another version. When the installed version isn't the one in `version`, the apply stops with an error: back up your databases, destroy mysql and apply again.
- On macOS, if root already has a password, put it in `rootPassword`. Otherwise Codify can't log in to manage databases and users.
- Linux needs systemd to run the server in the background. On WSL, turn systemd on in `/etc/wsl.conf`.
