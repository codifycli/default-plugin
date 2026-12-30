# dbeaver

[DBeaver](https://dbeaver.io) is a free database app. It connects to PostgreSQL, MySQL, SQLite and dozens of other databases, shows their tables in a tree, lets you edit rows like a spreadsheet and has a SQL editor with autocomplete. People use it so they don't have to remember a different command line client for every database they work with.

This resource installs DBeaver Community (the free, open source edition) on macOS and Linux, and can add connections to it, so a database you set up with Codify is already listed when you open the app.

## How it works

On macOS, Codify installs the `dbeaver-community` Homebrew cask. DBeaver bundles its own Java, so nothing else is needed.

On Linux, it depends on the distribution:

| System | Where DBeaver comes from |
|---|---|
| Debian, Ubuntu and their derivatives | `https://dbeaver.io/files/dbeaver-ce_latest_amd64.deb`, installed with apt |
| Fedora, RHEL and CentOS | `https://dbeaver.io/files/dbeaver-ce-latest-stable.x86_64.rpm`, installed with dnf |
| Arch and its derivatives | the `dbeaver` package from Arch's own repositories |

On Ubuntu that's the same as:

```bash
sudo apt install ./dbeaver-ce_latest_amd64.deb
```

DBeaver is found by `DBeaver.app` in `/Applications` or `~/Applications` on macOS, and by the `dbeaver-ce` or `dbeaver` command on Linux.

### Connections

DBeaver keeps its connections in `data-sources.json` in its default workspace:

- macOS: `~/Library/DBeaverData/workspace6/General/.dbeaver/data-sources.json`
- Linux: `~/.local/share/DBeaverData/workspace6/General/.dbeaver/data-sources.json`

Codify adds each connection in `connections` to that file, matched by name. PostgreSQL and MySQL are supported. This config:

```json
{
  "type": "dbeaver",
  "connections": [
    { "name": "Local Postgres", "type": "postgresql", "database": "app_development" }
  ]
}
```

writes this entry (the host defaults to `localhost`, the port to 5432 for PostgreSQL and 3306 for MySQL):

```json
"postgres-jdbc-codify-local-postgres": {
  "provider": "postgresql",
  "driver": "postgres-jdbc",
  "name": "Local Postgres",
  "save-password": false,
  "configuration": {
    "host": "localhost",
    "port": "5432",
    "url": "jdbc:postgresql://localhost:5432/app_development",
    "configurationType": "MANUAL",
    "type": "dev",
    "auth-model": "native",
    "database": "app_development"
  }
}
```

No user name or password goes in the file. DBeaver asks for them the first time you connect, and can save them in its own encrypted store. The first connection also downloads the database's JDBC driver, which DBeaver asks you to confirm.

Connections you made in DBeaver yourself are left alone. DBeaver writes this file while it runs, so quit it before you apply a change to `connections`.

## Destroying

Codify removes the connections it added, then the app: the Homebrew cask on macOS, the `dbeaver-ce` (or Arch `dbeaver`) package on Linux. Your other connections and SQL scripts in `DBeaverData` stay on Linux. On macOS the cask's zap step may delete DBeaver's data in `~/Library` too.

## Notes

- Installing on Linux needs sudo.
- DBeaver's .deb and .rpm are built for x86_64. On ARM Linux the apply stops with an error; use the [flatpak](https://codifycli.com/resources/flatpak) resource with `io.dbeaver.DBeaverCommunity` instead.
- To install the database servers themselves, see [postgres](https://codifycli.com/resources/postgres) and [mysql](https://codifycli.com/resources/mysql). For a terminal client, there's [pgcli](https://codifycli.com/resources/pgcli).
