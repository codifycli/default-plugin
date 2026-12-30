# wsl-conf

WSL (Windows Subsystem for Linux) runs Linux distributions such as Ubuntu inside Windows. Each distribution has a settings file of its own, `/etc/wsl.conf`, that WSL reads when the distribution starts. It decides whether systemd runs (needed for services like Docker or snap), where the Windows drives are mounted and with which permissions, the host name, whether Windows programs and the Windows PATH are available in Linux, and which user `wsl` logs in as.

This resource sets the keys you declare in `/etc/wsl.conf` of the distribution Codify runs in. It is a Linux resource: Codify applies it inside WSL, and it fails validation on a Linux machine that isn't running under WSL. Part of the [WSL group](https://codifycli.com/resources/groups/wsl).

## How it works

Codify checks that it runs under WSL (the `WSL_DISTRO_NAME` variable, WSL's interop entry in `/proc/sys/fs/binfmt_misc`, or a Microsoft kernel). It then reads `/etc/wsl.conf` and compares the keys you declared in the `[boot]`, `[automount]`, `[network]`, `[interop]` and `[user]` sections. Changed values are edited in place, new keys go at the end of their section, and comments and other keys stay. The file belongs to root, so Codify writes it with `install -m 644` as root, which asks for your sudo password.

WSL reads the file only when the distribution starts. After a change, Codify reminds you to close the distribution and run `wsl --terminate <distro>` from PowerShell; the next `wsl` command starts it with the new settings.

```json
[
  {
    "type": "wsl-conf",
    "boot": { "systemd": true },
    "automount": { "options": "metadata,umask=22,fmask=11" },
    "interop": { "appendWindowsPath": false },
    "user": { "default": "dev" }
  }
]
```

## Destroying

`codify destroy wsl-conf` removes the keys Codify manages from `/etc/wsl.conf` and the file itself if it's empty. Restart the distribution for WSL's defaults to apply again.

## Notes

- Settings of the WSL virtual machine (memory, processors, networking mode) are set on the Windows side with [wsl-config](https://codifycli.com/resources/wsl-config).
- The [wsl](https://codifycli.com/resources/wsl) resource already sets your default user when it installs a distribution. Set `user.default` here only to change it from inside Linux.
- `user.default` must name a user that exists in the distribution, or `wsl` falls back to root.
