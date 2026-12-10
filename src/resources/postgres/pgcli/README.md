# pgcli

[pgcli](https://www.pgcli.com) is a command line client for PostgreSQL databases. It does what `psql` does and adds auto-completion and syntax highlighting as you type.

This resource installs pgcli. Add [postgres](https://codifycli.com/resources/postgres) to install a server for it to connect to. Part of the [PostgreSQL group](https://codifycli.com/resources/groups/postgres).

## How it works

Codify installs pgcli with your system package manager: Homebrew on macOS, apt, dnf or yum on Linux. Destroying uninstalls it the same way. The resource has no parameters:

```json
[
  { "type": "pgcli" }
]
```

Connect with `pgcli postgres://user@localhost:5432/mydb`, or with the same flags as `psql`.
