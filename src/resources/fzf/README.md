# fzf

[fzf](https://junegunn.github.io/fzf/) is a fuzzy finder for the terminal. You feed it a list (files, past commands, git branches), and you can type a few letters in any order to narrow the list down as you type. It's usually used via its key bindings: Ctrl-R to find a command you ran last week, Ctrl-T to paste a file path without typing it out, and Alt-C to jump into a folder.

This resource installs fzf, adds those key bindings to your shell, and can set the variables that change how fzf's window looks and what files it lists.

## How it works

```json
{
  "type": "fzf",
  "defaultOptions": "--height 40% --layout reverse --border",
  "defaultCommand": "fd --type f --hidden --exclude .git",
  "ctrlTCommand": "fd --type f --hidden --exclude .git",
  "ctrlTOptions": "--preview 'bat --color=always {}'"
}
```

Codify installs fzf with Homebrew on macOS and pacman on Arch Linux. The fzf packaged by Debian and Ubuntu is older (0.44 on Ubuntu 24.04) and cannot print its own key bindings, so on other Linux distributions Codify downloads the newest release from fzf's GitHub page and installs the binary in `/usr/local/bin/fzf`. This requires your password.

A single line at the end of your `.zshrc` or `.bashrc` configures the key bindings:

```bash
source <(fzf --zsh)     # zsh
eval "$(fzf --bash)"    # bash
```

This line requires fzf 0.48 or newer. If you have an older fzf already on your PATH from your package manager, the apply stops and tells you to remove it first to avoid breaking your shell. A line you added yourself, or the `~/.fzf.zsh` line from fzf's old install script, counts as already set up. To skip updating your startup file, set `shellHook` to `false`. If you have both [oh-my-zsh](https://codifycli.com/resources/oh-my-zsh) and fzf in your config, oh-my-zsh is applied first, because its plugins also bind keys and the last one loaded wins.

The other settings are environment variables read by fzf, written as `export` lines in the same file:

| Setting | Variable | Used by |
|---|---|---|
| `defaultCommand` | `FZF_DEFAULT_COMMAND` | plain `fzf` |
| `defaultOptions` | `FZF_DEFAULT_OPTS` | every fzf window |
| `ctrlTCommand` | `FZF_CTRL_T_COMMAND` | Ctrl-T |
| `ctrlTOptions` | `FZF_CTRL_T_OPTS` | Ctrl-T |

Ctrl-T doesn't use `FZF_DEFAULT_COMMAND`, which surprises a lot of people, so if you want both to list files the same way, set both commands. [fd](https://github.com/sharkdp/fd) is popular because it skips anything ignored by your `.gitignore`. On Debian and Ubuntu fd's command is `fdfind` and bat's is `batcat`.

Open a new terminal after the apply for the key bindings to work.

## Destroying

Destroying removes the key bindings line and the `FZF_*` lines Codify manages, and uninstalls fzf the way Codify installed it: `brew uninstall`, `pacman -R`, or deleting `/usr/local/bin/fzf`. If you installed fzf another way (with git into `~/.fzf`, say), that installation and its own line in your startup file will remain.

## Notes

- On a Mac, Alt-C only works when your terminal sends Option as Meta: in Terminal turn on **Use Option as Meta key** in the profile's keyboard settings, in iTerm2 set the Option key to **Esc+**.
- Values are written in single quotes, so `$`, backticks and `*` reach fzf as you typed them.
- The key bindings work in zsh and bash. With fish or another shell the apply stops with an error: follow [fzf's setup guide](https://github.com/junegunn/fzf#setting-up-shell-integration) and set `shellHook` to `false`.
