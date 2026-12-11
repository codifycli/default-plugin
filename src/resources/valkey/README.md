# valkey

[Valkey](https://valkey.io) is an open source in-memory key-value store. The Linux Foundation started it from Redis 7.2 when Redis changed its license, and it works with the same clients, commands and `redis://` URLs. Apps use it as a cache, a session store and a queue for background jobs. Fedora 41 and later, RHEL 10 and Arch ship it in place of Redis.

This resource installs the Valkey server, keeps it running in the background and sets its port, password and settings. It takes the same parameters as [redis](https://codifycli.com/resources/redis).

## How it works

Codify installs Homebrew's `valkey` formula on macOS, the `valkey-server` package on Debian and Ubuntu and `valkey` on Fedora, RHEL, Rocky, Alma and Arch. Debian packages it from Debian 13 and Ubuntu from 24.10; on older releases use the redis resource.

Changes go to the running server with `CONFIG SET`, then `CONFIG REWRITE` saves them to its config file (`$(brew --prefix)/etc/valkey.conf` on macOS, `/etc/valkey/valkey.conf` on Linux), so they're kept after a restart. Codify talks to the server with `valkey-cli` and gives it the password through a file, never on the command line.

```json
[
  {
    "type": "valkey",
    "port": 6380,
    "password": "${{ secrets.user.VALKEY_PASSWORD }}",
    "settings": { "maxmemory": "512mb", "appendonly": true }
  }
]
```

Your app then connects with `redis://:<password>@localhost:6380`.

- **settings** take any setting from `valkey.conf`. Codify compares them the way Valkey stores them, so `512mb` matches the 536870912 bytes the server reports, and `true` and `false` mean `yes` and `no`. Only the settings you list are read and changed.
- **password** sets `requirepass`. Taking it out of the config leaves the password in place, so clients don't lose access without notice. If the server has a password that isn't the one in the config, Codify can't log in and tells you how to reset it.
- **port** moves the server to another port while it runs.
- **autoStart** (on by default) starts the server with the computer: `brew services` on macOS, systemd on Linux. With it off, the server only runs after Codify starts it to make a change, until the next restart. While it is stopped, Codify can't read it and takes the port, password and settings as configured.

Valkey and Redis can't be installed together: both use port 6379 and Homebrew links the same commands.

## Destroying

Removing Valkey stops the server and uninstalls it. On macOS Homebrew would keep `valkey.conf` with the port and password Codify saved, so Codify moves it to `valkey.conf.codify-backup` and a new install starts from the default config. The data (`dump.rdb` and the append-only files) stays in `$(brew --prefix)/var/db/valkey` on macOS or `/var/lib/valkey` on Linux, where a reinstall picks it up again.

## Notes

- Linux needs systemd to run the server in the background. On WSL, turn systemd on in `/etc/wsl.conf`.
