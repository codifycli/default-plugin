# pgcli

Installs [pgcli](https://www.pgcli.com), a PostgreSQL client for the terminal with auto-completion and syntax highlighting.

## How it works

Codify installs pgcli with your system package manager: Homebrew on macOS, apt, dnf or yum on Linux. Destroying uninstalls it the same way. The resource has no parameters:

```json
[
  { "type": "pgcli" }
]
```

Connect with `pgcli postgres://user@localhost:5432/mydb`, or with the same flags as `psql`.
