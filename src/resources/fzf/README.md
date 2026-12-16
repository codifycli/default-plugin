# fzf

[fzf](https://junegunn.github.io/fzf/) is a fuzzy finder for the terminal. You give it a list (files, past commands, git branches), start typing a few letters in any order, and it narrows the list down as you type. Most people use it through its key bindings: Ctrl-R to find a command you ran last week, Ctrl-T to paste a file path without typing it out, and Alt-C to jump into a folder.

This resource installs fzf, adds those key bindings to your shell, and can set the variables that change which files fzf lists and how its window looks.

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

On macOS Codify installs fzf with Homebrew, and on Arch Linux with pacman. Debian and Ubuntu package an older fzf (Ubuntu 24.04 has 0.44) that can't print its own key bindings, so on other Linux distributions Codify downloads the newest release from fzf's GitHub page and puts the binary in `/usr/local/bin/fzf`. That step asks for your password.

The key bindings come from one line at the end of your `.zshrc` or `.bashrc`:

```bash
source <(fzf --zsh)     # zsh
eval "$(fzf --bash)"    # bash
```

That line needs fzf 0.48 or newer. If an older fzf from your package manager is already on your PATH, the apply stops and tells you to remove it first, so the line doesn't break your shell. A line you added yourself, or the `~/.fzf.zsh` line from fzf's old install script, counts as already set up. Set `shellHook` to `false` to leave your startup file alone. Codify applies [oh-my-zsh](https://codifycli.com/resources/oh-my-zsh) first when both are in your config, because its plugins bind keys too and the last one loaded wins.

The other settings are environment variables fzf reads, written as `export` lines in the same file:

| Setting | Variable | Used by |
|---|---|---|
| `defaultCommand` | `FZF_DEFAULT_COMMAND` | plain `fzf` |
| `defaultOptions` | `FZF_DEFAULT_OPTS` | every fzf window |
| `ctrlTCommand` | `FZF_CTRL_T_COMMAND` | Ctrl-T |
| `ctrlTOptions` | `FZF_CTRL_T_OPTS` | Ctrl-T |

Ctrl-T doesn't use `FZF_DEFAULT_COMMAND`, which surprises a lot of people, so set both commands if you want both to list files the same way. [fd](https://github.com/sharkdp/fd) is a popular choice because it skips whatever your `.gitignore` ignores. On Debian and Ubuntu its command is `fdfind` and bat's is `batcat`.

Open a new terminal after the apply for the key bindings to work.

## Destroying

Destroying removes the key bindings line and the `FZF_*` lines Codify manages, then uninstalls fzf the way Codify installed it: `brew uninstall`, `pacman -R`, or deleting `/usr/local/bin/fzf`. An fzf you installed another way (with git into `~/.fzf`, say) stays, along with its own line in your startup file.

## Notes

- On a Mac, Alt-C only works when your terminal sends Option as Meta: in Terminal turn on **Use Option as Meta key** in the profile's keyboard settings, in iTerm2 set the Option key to **Esc+**.
- Values are written in single quotes, so `$`, backticks and `*` reach fzf as you typed them.
- The key bindings work in zsh and bash. With fish or another shell the apply stops with an error: follow [fzf's setup guide](https://github.com/junegunn/fzf#setting-up-shell-integration) and set `shellHook` to `false`.
