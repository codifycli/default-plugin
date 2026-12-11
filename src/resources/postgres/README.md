# postgres

[PostgreSQL](https://www.postgresql.org) is an open source relational database. Apps keep their data in its tables and query it with SQL. Most web frameworks support it, so developers usually run a local copy that matches the version they use in production.

This resource installs the PostgreSQL server, keeps it running in the background, and creates the databases, roles and extensions you list. It also changes server settings like `max_connections`. Part of the [PostgreSQL group](https://codifycli.com/resources/groups/postgres).

## How it works

On macOS, Codify installs Homebrew's `postgresql@<version>` formula and adds its `bin` folder to your PATH, since Homebrew doesn't link versioned formulae. The formula creates the data directory with your user as the superuser.

On Debian and Ubuntu, Codify adds the official PostgreSQL apt repository (apt.postgresql.org) and installs `postgresql-<version>`, which creates the `<version>/main` cluster. On Fedora, RHEL, Rocky and Alma it adds the official yum repository (download.postgresql.org), installs `postgresql<version>-server` and `-contrib` and runs initdb. These repositories have every supported version for every release, which the distributions' own packages don't. On Arch, Manjaro and EndeavourOS Codify installs Arch's `postgresql` package and runs initdb for `/var/lib/postgres/data` as the `postgres` user. Arch only packages the current major version, so `version` has to match it (Codify says which one when it doesn't). On Linux Codify also creates a superuser role and a database named after your user, so `psql` works without `sudo -u postgres`, the same as on macOS.

`version` is the major version (`"17"`). Without it Codify installs 18. When a server is already installed, Codify manages that one and doesn't change its major version: moving data to a new major takes `pg_upgrade`, so the apply stops with an error until you set `version` back or migrate yourself.

```json
[
  {
    "type": "postgres",
    "version": "18",
    "users": [
      { "name": "app", "password": "${{ secrets.user.POSTGRES_APP_PASSWORD }}", "createdb": true }
    ],
    "databases": [
      { "name": "app_development", "owner": "app", "extensions": ["pg_trgm"] },
      { "name": "app_test", "owner": "app" }
    ],
    "settings": { "max_connections": 200, "log_statement": "all" }
  }
]
```

Your app then connects with `postgres://app:<password>@localhost:5432/app_development`.

- **users** are login roles. Codify checks a password against the hash PostgreSQL stores, so it notices a wrong one even though local connections often don't ask for a password. Roles you didn't list stay as they are.
- **databases** are created with `CREATE DATABASE`. `extensions` are created with `CREATE EXTENSION`. Extensions that ship with PostgreSQL (`pg_trgm`, `uuid-ossp`, `hstore`, `citext`) just work. pgvector and PostGIS have to be installed first: with the [homebrew](https://codifycli.com/resources/homebrew) resource on macOS (`"formulae": ["pgvector"]`), or the `postgresql-18-pgvector` (apt) and `pgvector_18` (dnf) packages from the repository Codify adds on Linux. On Arch they're `pgvector` and `postgis` in the official repositories ([pacman](https://codifycli.com/resources/pacman)).
- **settings** go through `ALTER SYSTEM`, which writes them to `postgresql.auto.conf` in the data directory. Codify reloads the server, and restarts it for settings like `shared_buffers` that need it. Only the settings you list are read and changed. Use `port` instead of `settings.port`.
- **autoStart** (on by default) starts the server with the computer: `brew services` on macOS, systemd on Linux (`start.conf` of the cluster on Debian). With it off, the server only runs after Codify starts it to make a change, until the next restart. While it is stopped, Codify can't read the databases and roles, so a plan lists them as changes. Applying it is safe: Codify checks again and skips what exists.

## Destroying

`codify destroy postgres` asks which databases and roles to drop, or whether to remove PostgreSQL itself. Dropping a database deletes its data. Dropping a role gives what it owned to your superuser role first. Removing PostgreSQL stops the server, uninstalls it and **deletes its data directory**, every database in it included. On Debian, Ubuntu, Fedora and RHEL the package repository goes too, once no other PostgreSQL version is left.

## Notes

- Linux needs systemd to run the server in the background. On WSL, turn systemd on in `/etc/wsl.conf`.
- On Arch, a system upgrade (`pacman -Syu`, which Codify also runs before installing packages) can bring a new PostgreSQL major version. The server then won't start until the data is migrated with `pg_upgrade` (Arch's `postgresql-old-upgrade` package has the previous version's binaries for that). To choose when that happens, add `postgresql` to `IgnorePkg` in `/etc/pacman.conf`.
- If another PostgreSQL version already uses port 5432 on Debian or Ubuntu, the new cluster gets 5433. Set `port` to choose one.
- Codify manages one major version. Other installed versions are left alone.
