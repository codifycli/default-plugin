# fish

A shell is the program that reads the commands you type in a terminal. Most computers start you in zsh or bash. [fish](https://fishshell.com) (the "friendly interactive shell") is an alternative that works well without any setup: it suggests the rest of a command from your history as you type, colors commands red when they don't exist, and completes options for most tools. People switch to it so they don't have to spend an afternoon on plugins and a `.zshrc` to get the same thing.

This resource installs fish, can make it the shell every new terminal opens, installs plugins with [fisher](https://github.com/jorgebucaran/fisher) (the usual fish plugin manager) and writes your abbreviations.

## How it works

fish is installed with Homebrew on macOS and with the system package manager on Linux (apt, dnf, yum or pacman).

With `defaultShell: true`, Codify makes fish your login shell in two steps, both as root so nothing asks for your password:

```bash
echo /opt/homebrew/bin/fish | sudo tee -a /etc/shells          # only when it isn't listed yet
sudo dscl . -create /Users/ada UserShell /opt/homebrew/bin/fish   # macOS
sudo usermod -s /usr/bin/fish ada                                 # Linux
```

`chsh` refuses a shell that isn't in `/etc/shells`, and Homebrew doesn't add its fish there, which is the step that usually trips people up. Terminals opened after the apply start in fish. Setting `defaultShell` back to `false` switches you to the shell Codify was started from, or zsh on macOS and bash on Linux. If you leave `defaultShell` out, your login shell isn't checked or changed.

`plugins` are installed with fisher. The first time, Codify downloads fisher's script and runs `fisher install jorgebucaran/fisher`, as fisher's README says. Each plugin is then a `fisher install`. Codify reads `fisher list` to see what's installed and only manages the plugins you list, so ones you added yourself stay.

`abbreviations` go in `~/.config/fish/conf.d/codify-abbreviations.fish`, which fish reads every time it starts. An abbreviation turns into the full command when you press space, so `gco` becomes `git checkout` on the prompt and in your history:

```fish
abbr --add --global gco 'git checkout'
```

```json
[
  { "type": "fzf" },
  {
    "type": "fish",
    "defaultShell": true,
    "plugins": ["PatrickF1/fzf.fish", "jorgebucaran/autopair.fish"],
    "abbreviations": { "gs": "git status", "gco": "git checkout" }
  }
]
```

## Destroying

`codify destroy fish` removes the listed plugins and abbreviations, switches your login shell back if it is fish, takes fish out of `/etc/shells` and uninstalls the package. `~/.config/fish` stays, with your history, `config.fish` and fisher, so a reinstall picks up where you left off.

## Notes

- Your `.zshrc` and `.bashrc` aren't read by fish. Tools that hook into the shell ([starship](https://codifycli.com/resources/starship), [zoxide](https://codifycli.com/resources/zoxide), [atuin](https://codifycli.com/resources/atuin), nvm) need their fish setup, usually one line such as `starship init fish | source` in a file in `~/.config/fish/conf.d/`. The [file](https://codifycli.com/resources/file) resource can write it. nvm itself doesn't run in fish: the `jorgebucaran/nvm.fish` plugin is the usual replacement.
- fish isn't a POSIX shell, so bash snippets with `if [ ... ]; then` or `for x in ...; do` don't paste in as they are. Scripts with a `#!/bin/bash` line still run with bash.
- On a Mac, Homebrew's folder isn't on fish's PATH until you add it. Homebrew's own line for fish does that: `/opt/homebrew/bin/brew shellenv | source` in `~/.config/fish/conf.d/homebrew.fish`.
- Codify runs commands with the shell in `$SHELL`. Once a terminal opens fish, resources that add lines to a startup file write them to `~/.config/fish/config.fish`, and most of those lines are written for zsh and bash. Run Codify from zsh or bash when that matters (type `zsh` or `bash` first).
- fisher needs fish 3.4 or newer. Ubuntu 22.04 ships 3.3, so plugins need a newer fish there (the fish PPA).
