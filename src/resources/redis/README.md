# redis

[Redis](https://redis.io) is an in-memory key-value store. Apps use it as a cache, a session store and a queue for background jobs (Sidekiq, BullMQ, Celery), because reads and writes take well under a millisecond. It can also save its data to disk, so it survives a restart.

This resource installs the Redis server, keeps it running in the background and sets its port, password and settings. [valkey](https://codifycli.com/resources/valkey) is the same thing for Valkey, the open source fork of Redis.

## How it works

Codify installs Homebrew's `redis` formula on macOS, the `redis-server` package on Debian and Ubuntu and `redis` on RHEL, Rocky and Alma. Fedora 41 and later, RHEL 10 and Arch ship Valkey in place of Redis (on Arch, Redis is only in the AUR); there, use the valkey resource, which works with the same clients.

Changes go to the running server with `CONFIG SET`, then `CONFIG REWRITE` saves them to its config file (`$(brew --prefix)/etc/redis.conf` on macOS, `/etc/redis/redis.conf` on Linux), so they're kept after a restart. Codify talks to the server with `redis-cli` and gives it the password through a file, never on the command line.

```json
[
  {
    "type": "redis",
    "password": "${{ secrets.user.REDIS_PASSWORD }}",
    "settings": {
      "maxmemory": "256mb",
      "maxmemory-policy": "allkeys-lru",
      "appendonly": true
    }
  }
]
```

Your app then connects with `redis://:<password>@localhost:6379`.

- **settings** take any setting from `redis.conf`. Codify compares them the way Redis stores them, so `256mb` matches the 268435456 bytes the server reports, and `true` and `false` mean `yes` and `no`. Only the settings you list are read and changed. Settings that can only change on startup, like `databases`, are rejected by the server.
- **password** sets `requirepass`. Taking it out of the config leaves the password in place, so clients don't lose access without notice. If the server has a password that isn't the one in the config, Codify can't log in and tells you how to reset it.
- **port** moves the server to another port while it runs.
- **autoStart** (on by default) starts the server with the computer: `brew services` on macOS, systemd on Linux. With it off, the server only runs after Codify starts it to make a change, until the next restart. While it is stopped, Codify can't read it and takes the port, password and settings as configured.

Redis and Valkey can't be installed together: both use port 6379 and Homebrew links the same commands.

## Destroying

Removing Redis stops the server and uninstalls it. On macOS Homebrew would keep `redis.conf` with the port and password Codify saved, so Codify moves it to `redis.conf.codify-backup` and a new install starts from the default config. The data (`dump.rdb` and the append-only files) stays in `$(brew --prefix)/var/db/redis` on macOS or `/var/lib/redis` on Linux, where a reinstall picks it up again.

## Notes

- Linux needs systemd to run the server in the background. On WSL, turn systemd on in `/etc/wsl.conf`.
