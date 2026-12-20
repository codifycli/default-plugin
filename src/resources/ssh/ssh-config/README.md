# ssh-config

The SSH config file (`~/.ssh/config`) holds settings per host: which user name, key and port to use, and options like keeping connections alive. With it, `ssh my-server` is enough instead of a long command.

This resource manages the `Host` blocks in that file. Part of the [SSH group](https://codifycli.com/resources/groups/ssh).

## How it works

Each entry in `hosts` becomes a block in the file. Option names are the ones `ssh_config` uses, with the same capitalization:

```json
[
  {
    "type": "ssh-config",
    "hosts": [
      {
        "Host": "github.com",
        "AddKeysToAgent": true,
        "UseKeychain": true,
        "IdentityFile": "~/.ssh/id_ed25519"
      },
      {
        "Host": "build-box",
        "HostName": "10.0.4.12",
        "User": "deploy",
        "Port": 2222
      }
    ]
  }
]
```

Every block needs a `Host` or a `Match`. Blocks are matched by their `Host` value: changing an option rewrites that block, and removing a block from the list deletes it on the next apply. Host blocks you wrote by hand stay as they are. If `~/.ssh/config` doesn't exist, Codify creates it with permissions `600`. On Windows the file is `%USERPROFILE%\.ssh\config`, which the OpenSSH Client that comes with Windows reads. With WSL, add `"target": "windows"` for this file; the Linux side has its own `~/.ssh/config`.

`codify import ssh-config` reads the blocks that are in the file now.

## Destroying

Destroying renames `~/.ssh/config` to `~/.ssh/config_deleted_by_codify` instead of deleting it, so you can recover it.

## Notes

- `UseKeychain` is macOS only, so Codify doesn't write it on Linux, where ssh would refuse the whole file. A block that already has it there gets rewritten without it. For a `~/.ssh/config` you share between machines, `"IgnoreUnknown": "UseKeychain"` makes Linux skip the line: Codify always writes `IgnoreUnknown` right below the `Host` line, because ssh only skips options listed after it.
- See the [ssh_config manual](https://man.openbsd.org/ssh_config.5) for every option.
