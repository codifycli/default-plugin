# atuin

[Atuin](https://atuin.sh) replaces your shell's existing history with a small database. Instead of Ctrl-R searching one match at a time, pressing Ctrl-R or the up arrow brings up a full screen search of your entire history, showing the command, the folder it ran in, when it was run, how long it took and whether it failed. You can filter down to this terminal, this folder or this Git repository, and with a free account your history syncs, end to end encrypted, to your other computers.

This resource installs Atuin, adds an init line to your `~/.zshrc` or `~/.bashrc`, imports existing history from your shell, and writes any settings you list to Atuin's `config.toml`.

## How it works

Atuin is installed with Homebrew on macOS and with pacman on Arch based systems. On other Linux systems Codify downloads the newest release from GitHub into `/usr/local/bin`, because Debian, Ubuntu and Fedora only package Atuin in their newest releases.

Codify appends Atuin's init line to the end of your shell startup file, as Atuin's docs want it (after Oh My Zsh and other key bindings). For bash, that's all that's needed, because `atuin init bash` includes its own copy of bash-preexec.

```bash
eval "$(atuin init zsh)"
```

Immediately after install, `atuin import auto` imports your existing `~/.zsh_history` or `~/.bash_history` file into Atuin, so older commands are available for search from day one. If you want to start with an empty history, set `importHistory` to `false`. If there is no history file to import (for example on a fresh install), the import fails and only prints a message.

Codify writes `settings` one by one with `atuin config set`, preserving comments in `config.toml` and validating each value. For settings in a table, use `table.name`:

```json
{
  "type": "atuin",
  "settings": {
    "bind_up_arrow": false,
    "enter_accept": false,
    "filter_mode": "workspace",
    "style": "full",
    "daemon.enabled": true
  }
}
```

Only the settings you list are managed. You cannot set lists such as `history_filter` this way, and must add them to `config.toml` yourself (you can see where that is with `atuin info`: `~/.atuin/config.toml`, or `~/.config/atuin/config.toml` on older installs).

## Destroying

`codify destroy atuin` removes the settings you listed from `config.toml`, removes the init line and uninstalls Atuin if it was installed with Homebrew, pacman or Codify's download. If Atuin was installed with its own install script (`~/.atuin/bin`) or cargo, it stays installed and you get a message. Your history database stays, so if you install Atuin again, you get your history back.

## Notes

- Sync needs an account: run `atuin register` (or `atuin login` on your second computer) once Atuin is installed. Codify doesn't log in for you.
- [fzf](https://codifycli.com/resources/fzf) also binds Ctrl-R. When both are in a config Codify sets Atuin up last, so Atuin's binding wins.
- Only zsh and bash are set up. For fish or nushell, set `shellHook` to `false` and follow Atuin's docs.
