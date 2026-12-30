# wsl-config

WSL (Windows Subsystem for Linux) runs Linux distributions such as Ubuntu inside Windows. With WSL 2, every distribution runs in one lightweight virtual machine, and Windows reads the settings of that machine from a file in your user folder, `%USERPROFILE%\.wslconfig`: how much memory and how many processors it may use, its swap, how it is networked, and features still being tried out. By default WSL can take half of your memory, which is why many people cap it.

This resource sets the keys you declare in `.wslconfig` and leaves everything else in the file alone. Part of the [WSL group](https://codifycli.com/resources/groups/wsl).

## How it works

Codify reads `.wslconfig` and compares the keys you declared, in the `[wsl2]` and `[experimental]` sections, with what the file says. Text values compare without case, so `8gb` matches `8GB`. When a value differs, Codify changes that line and keeps its comment; a missing key goes at the end of its section, and a missing section at the end of the file. Comments, blank lines and keys Codify doesn't manage, such as `kernel`, stay as they are.

WSL only reads the config file when the WSL virtual machine starts. When you change this file, Codify reminds you to run `wsl --shutdown`, which will stop all running distributions. The next time you run a `wsl` command, it will start them again with the new settings. Codify does not run it for you, as it would also stop the programs you have running in Linux.

```json
[
  {
    "type": "wsl-config",
    "wsl2": {
      "memory": "8GB",
      "processors": 4,
      "swap": "4GB",
      "networkingMode": "mirrored",
      "dnsTunneling": true
    },
    "experimental": {
      "autoMemoryReclaim": "gradual",
      "sparseVhd": true
    }
  }
]
```

## Destroying

`codify destroy wsl-config` removes the keys Codify manages from `.wslconfig`, so WSL's defaults apply again after `wsl --shutdown`. When nothing else is left in the file, the file is deleted.

## Notes

- Settings for a single distribution, like systemd or the default user, live in that distribution's `/etc/wsl.conf`. Use [wsl-conf](https://codifycli.com/resources/wsl-conf) for those.
- `networkingMode: "mirrored"`, `dnsTunneling`, `firewall` and `autoProxy` need Windows 11 22H2 or later. Older versions of Windows ignore them.
- Install WSL and a distribution with [wsl](https://codifycli.com/resources/wsl).
