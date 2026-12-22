# zoxide

Moving around in a terminal means typing `cd` with the full path to a folder, or a long chain of `cd ..` and tab presses. [zoxide](https://github.com/ajeetdsouza/zoxide) remembers every folder you `cd` into and how often you go there. After that, `z proj` takes you to `~/code/work/my-project` from anywhere, because it's the folder you use most whose path matches "proj". `zi` opens a list of matches to pick from. It is a rewrite of the older `z` and `autojump` tools and works in zsh and bash.

This resource installs zoxide and adds its init line to your shell startup file. It can also set zoxide up as `cd` itself.

## How it works

On macOS zoxide is installed with Homebrew, and on Arch based systems with pacman. On other Linux systems Codify downloads the newest release from GitHub into `/usr/local/bin`. Ubuntu 22.04 packages a version too old for `--cmd`, and Red Hat based systems only have it in EPEL.

Codify then appends zoxide's init line to the end of `~/.zshrc` or `~/.bashrc`. This is where zoxide's docs want it, after Oh My Zsh and other plugins:

```bash
eval "$(zoxide init zsh)"
```

With `"command": "cd"` the line becomes `eval "$(zoxide init zsh --cmd cd)"`. `cd` then works as before for folders that exist. It jumps to the best match when the name isn't a folder where you are, and `cdi` opens the picker. Changing `command` replaces the line.

```json
[
  { "type": "fzf" },
  { "type": "zoxide", "command": "cd" }
]
```

zoxide starts with an empty list and fills it as you `cd` around. To bring over history from `z` or autojump, run `zoxide import --from z ~/.z` (or `--from autojump` with its data file) once.

## Destroying

`codify destroy zoxide` removes the init line. It also uninstalls zoxide if Homebrew, pacman or Codify's download put it there. A zoxide installed another way (cargo, a distribution package) is left in place with a message. The list of folders zoxide learned stays in `~/.local/share/zoxide` (`~/Library/Application Support/zoxide` on macOS), so reinstalling picks up where you left off.

## Notes

- `zi` and `cdi` need [fzf](https://codifycli.com/resources/fzf) for the picker. Codify orders zoxide after fzf and [oh-my-zsh](https://codifycli.com/resources/oh-my-zsh) when they're in the same config, so its line lands last.
- Oh My Zsh has a `z` plugin of its own. zoxide's `z` replaces it once the init line runs, so you can drop `z` from your Oh My Zsh plugins.
- Only zsh and bash are set up. For fish or nushell, set `shellHook` to `false` and follow zoxide's own instructions.
