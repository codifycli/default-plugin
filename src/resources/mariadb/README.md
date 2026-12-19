# mariadb

[MariaDB](https://mariadb.org) is an open source relational database that started as a fork of MySQL. It speaks the same protocol and SQL, so apps and tools built for MySQL (WordPress, Laravel, the `mysql` client libraries) work with it. Debian and most Linux distributions ship it in place of MySQL.

This resource installs the MariaDB server, keeps it running in the background, and creates the databases and users you list. It can also set the root password, the port and server options. It takes the same parameters as [mysql](https://codifycli.com/resources/mysql).

## How it works

On macOS, Codify installs Homebrew's `mariadb` formula, or `mariadb@<version>` when you set `version` (11.8 and 12.3 are long term support releases), and adds its `bin` folder to your PATH since versioned formulae aren't linked. Homebrew creates the data directory with two accounts that log in over the local socket without a password: root and your own user.

On Debian, Ubuntu, Fedora, RHEL, Rocky and Alma Codify installs the `mariadb-server` package. On Arch, Manjaro and EndeavourOS it installs `mariadb` and creates the data directory with `mariadb-install-db`, which Arch's package leaves to you. You get the version your distribution packages and `version` is ignored. Codify also creates an account named after your user that logs in over the socket without a password and has every privilege, so you can run `mariadb` without `sudo`. Codify uses it to read and change the server.

```json
[
  {
    "type": "mariadb",
    "databases": [
      { "name": "wordpress", "charset": "utf8mb4", "collation": "utf8mb4_unicode_ci" }
    ],
    "users": [
      { "name": "wordpress", "password": "${{ secrets.user.WORDPRESS_DB_PASSWORD }}", "databases": ["wordpress"] }
    ],
    "settings": { "innodb_buffer_pool_size": "512M" }
  }
]
```

- **users** get `GRANT ALL PRIVILEGES` on each database in their `databases`. Taking a database off the list doesn't revoke the grant. `host` defaults to `localhost`; use `%` for an account that connects over the network. Codify checks a password by logging in with it. Accounts you didn't list stay as they are.
- **rootPassword** adds a password to `root@localhost`. Root can still log in over the socket as the root user, so `sudo mariadb` keeps working.
- **port** and **settings** go into an option file only Codify writes, then the server restarts: `$(brew --prefix)/etc/my.cnf.d/codify.cnf` on macOS, `/etc/mysql/mariadb.conf.d/99-codify.cnf` on Debian and Ubuntu and `/etc/my.cnf.d/99-codify.cnf` on Fedora, RHEL and Arch. Options you remove from the config are removed from the file.
- **autoStart** (on by default) starts the server with the computer: `brew services` on macOS, systemd on Linux. With it off, the server only runs after Codify starts it to make a change, until the next restart. While it is stopped, a plan lists the databases and users as changes. Applying it is safe: Codify checks again and skips what exists.

MariaDB and MySQL can't be installed together. They provide the same `mysqld` server and use the same data directory, so Codify stops with an error when the other one is installed.

## Destroying

`codify destroy mariadb` asks which databases and users to drop, or whether to remove MariaDB itself. Dropping a database deletes its data. Removing MariaDB stops the server, uninstalls it and **deletes its data directory** (`$(brew --prefix)/var/mysql` on macOS, `/var/lib/mysql` on Linux), every database in it included.

On macOS, Homebrew keeps `$(brew --prefix)/etc/my.cnf` after an uninstall. Codify deletes it when it still holds only the defaults the formula wrote, so installing MySQL later doesn't read MariaDB's settings. A my.cnf you edited stays.

## Notes

- Codify doesn't move a server to another version. When the installed version isn't the one in `version`, the apply stops with an error: back up your databases, destroy mariadb and apply again.
- Linux needs systemd to run the server in the background. On WSL, turn systemd on in `/etc/wsl.conf`.
