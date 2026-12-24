# atuin

Your shell keeps a list of the commands you ran, and Ctrl-R searches it one match at a time. [Atuin](https://atuin.sh) replaces that list with a small database. Press Ctrl-R or the up arrow and you get a full screen search of every command you ever ran, with the folder it ran in, when, how long it took and whether it failed. You can narrow it to this terminal, this folder or this Git repository, and if you make a free account it syncs your history, end to end encrypted, to your other computers.

This resource installs Atuin, adds its init line to `~/.zshrc` or `~/.bashrc`, imports the history your shell already saved, and writes the settings you list into Atuin's `config.toml`.

## How it works

On macOS Atuin is installed with Homebrew, and on Arch based systems with pacman. On other Linux systems Codify downloads the newest release from GitHub into `/usr/local/bin`: Debian, Ubuntu and Fedora only package Atuin in their newest releases.

Codify then appends Atuin's init line to the end of your shell startup file, where Atuin's docs want it (after Oh My Zsh and other key bindings). Bash needs nothing else, because `atuin init bash` brings its own copy of bash-preexec.

```bash
eval "$(atuin init zsh)"
```

Right after installing, `atuin import auto` copies your existing `~/.zsh_history` or `~/.bash_history` into Atuin, so older commands show up in the search from the first day. Set `importHistory` to `false` to start empty. A failed import (no history file yet) only prints a message.

`settings` are written one by one with `atuin config set`, so the comments in `config.toml` stay and Atuin checks each value. Settings in a table use `table.name`:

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

Only the settings you list are managed. Lists such as `history_filter` can't be set this way; add those to `config.toml` yourself (`atuin info` prints where it is: `~/.atuin/config.toml`, or `~/.config/atuin/config.toml` on older installs).

## Destroying

`codify destroy atuin` takes the settings you listed out of `config.toml`, removes the init line and uninstalls Atuin if Homebrew, pacman or Codify's download put it there. An Atuin installed with its own install script (`~/.atuin/bin`) or cargo stays, with a message. Your history database stays too, so installing Atuin again brings it all back.

## Notes

- Sync needs an account: run `atuin register` (or `atuin login` on your second computer) once Atuin is installed. Codify doesn't log in for you.
- [fzf](https://codifycli.com/resources/fzf) also binds Ctrl-R. When both are in a config Codify sets Atuin up last, so Atuin's binding wins.
- Only zsh and bash are set up. For fish or nushell, set `shellHook` to `false` and follow Atuin's docs.
