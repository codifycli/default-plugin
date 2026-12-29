# fish

A shell is a program that reads commands typed into a terminal. On most computers you start in zsh or bash. [fish](https://fishshell.com) (the "friendly interactive shell") is an alternative that works well without any setup. It suggests the rest of a command from your history as you type, colors commands red when they don't exist, and completes options for most tools. It's popular because people don't want to spend an afternoon on plugins and a `.zshrc` to get the same thing.

This resource installs fish, can set it as the shell for new terminals, installs plugins using [fisher](https://github.com/jorgebucaran/fisher) (the standard fish plugin manager) and sets your abbreviations.

## How it works

On macOS, fish is installed with Homebrew. On Linux, it is installed with the system package manager (apt, dnf, yum or pacman).

With `defaultShell: true`, Codify sets fish as your login shell in two steps, both as root so that you're never asked for your password:

```bash
echo /opt/homebrew/bin/fish | sudo tee -a /etc/shells          # only when it isn't listed yet
sudo dscl . -create /Users/ada UserShell /opt/homebrew/bin/fish   # macOS
sudo usermod -s /usr/bin/fish ada                                 # Linux
```

`chsh` refuses a shell that isn't in `/etc/shells`, and Homebrew doesn't add its fish there (the step people usually miss). New terminals after the apply start in fish. Setting `defaultShell` back to `false` switches you to the shell Codify was started from, or zsh on macOS and bash on Linux. If you leave `defaultShell` out, your login shell isn't checked or changed.

`plugins` are installed using fisher. The first time, Codify downloads fisher's script and runs `fisher install jorgebucaran/fisher` as instructed in fisher's README. Then each plugin is installed with a `fisher install`. To see what's already installed, Codify runs `fisher list`. Codify only manages the plugins you list, so it won't remove plugins you've installed yourself.

Codify writes `abbreviations` to `~/.config/fish/conf.d/codify-abbreviations.fish`, which fish reads every time it starts. An abbreviation expands into the full command when you press space, so `gco` will appear as `git checkout` on the prompt and in your history:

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

`codify destroy fish` removes the listed plugins and abbreviations, switches your login shell back if it is fish, removes fish from `/etc/shells` and uninstalls the package. `~/.config/fish` is not deleted, so your history, `config.fish` and fisher will be there if you reinstall.

## Notes

- Your `.zshrc` and `.bashrc` aren't read by fish. Tools that hook into the shell ([starship](https://codifycli.com/resources/starship), [zoxide](https://codifycli.com/resources/zoxide), [atuin](https://codifycli.com/resources/atuin), nvm) need their fish setup, usually one line such as `starship init fish | source` in a file in `~/.config/fish/conf.d/`. The [file](https://codifycli.com/resources/file) resource can write it. nvm itself doesn't run in fish. The `jorgebucaran/nvm.fish` plugin is the usual replacement.
- fish isn't a POSIX shell, so bash snippets with `if [ ... ]; then` or `for x in ...; do` don't paste in as they are. Scripts with a `#!/bin/bash` line still run with bash.
- On a Mac, Homebrew's folder isn't on fish's PATH until you add it. Homebrew's own line for fish does that: `/opt/homebrew/bin/brew shellenv fish | source` in `~/.config/fish/conf.d/homebrew.fish`.
- Codify runs commands with the shell in `$SHELL`. Once a terminal opens fish, resources that add lines to a startup file write them to `~/.config/fish/config.fish`, and most of those lines are written for zsh and bash. Run Codify from zsh or bash when that matters (type `zsh` or `bash` first).
- fisher needs fish 3.4 or newer. Ubuntu 22.04 ships 3.3, so plugins need a newer fish there (the fish PPA).
