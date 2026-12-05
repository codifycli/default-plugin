# ssh-config

Manages the `Host` blocks in your SSH config file (`~/.ssh/config`): which user, key, port and options to use for each host.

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

Every block needs a `Host` or a `Match`. Blocks are matched by their `Host` value: changing an option rewrites that block, and removing a block from the list deletes it on the next apply. Blocks you wrote yourself and never listed are left alone. If `~/.ssh/config` doesn't exist, Codify creates it with permissions `600`.

`codify import ssh-config` reads the blocks that are in the file now.

## Destroying

Destroying renames `~/.ssh/config` to `~/.ssh/config_deleted_by_codify` instead of deleting it, so you can recover it.

## Notes

- `UseKeychain` is macOS only. If the same file is used on Linux, add `"IgnoreUnknown": "UseKeychain"` to the block.
- See the [ssh_config manual](https://man.openbsd.org/ssh_config.5) for every option.
