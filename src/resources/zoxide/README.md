# zoxide

Typically when moving around in a terminal you either type `cd` with the full path to a folder, or a long chain of `cd ..` and tab presses. [zoxide](https://github.com/ajeetdsouza/zoxide) keeps track of the folders you `cd` into and how often you go there. Then, from anywhere you can type `z proj` and it will take you to `~/code/work/my-project`, because that's the folder you use most whose path matches "proj". Use `zi` to get a list of matches to pick from. It's a rewrite of the older `z` and `autojump` tools, and works in zsh and bash.

This resource installs zoxide and adds its init line to your shell startup file. Optionally, it can set zoxide as `cd`.

## How it works

On macOS zoxide is installed via Homebrew. On Arch based systems it is installed via pacman. On other Linux systems Codify downloads the latest release from GitHub to `/usr/local/bin`. The Ubuntu 22.04 package is too old to support `--cmd`, and on Red Hat based systems it's only available via EPEL.

Codify appends zoxide's init line to the end of `~/.zshrc` or `~/.bashrc`. That's where zoxide's docs want it, after Oh My Zsh and other plugins:

```bash
eval "$(zoxide init zsh)"
```

If you use `"command": "cd"`, the line becomes `eval "$(zoxide init zsh --cmd cd)"`. `cd` behaves as before for existing folders, jumps to the best match if the name is not a folder in your current directory, and `cdi` opens the picker. If you change `command`, it changes the line.

```json
[
  { "type": "fzf" },
  { "type": "zoxide", "command": "cd" }
]
```

zoxide will begin filling up its list as you `cd` around. If you already have a list from `z` or autojump, you can import it with `zoxide import --from z ~/.z` (or `--from autojump` with its data file).

## Destroying

`codify destroy zoxide` removes the init line, and uninstalls zoxide if it was installed by Homebrew, pacman or Codify's download. If zoxide was installed another way (cargo, a distribution package), it's left in place with a message. The list of folders zoxide learned remains in `~/.local/share/zoxide` (`~/Library/Application Support/zoxide` on macOS), so reinstalling picks up where you left off.

## Notes

- `zi` and `cdi` need [fzf](https://codifycli.com/resources/fzf) for the picker. Codify orders zoxide after fzf and [oh-my-zsh](https://codifycli.com/resources/oh-my-zsh) when they're in the same config, so its line lands last.
- Oh My Zsh has a `z` plugin of its own. zoxide's `z` replaces it once the init line runs, so you can drop `z` from your Oh My Zsh plugins.
- Only zsh and bash are set up. For fish or nushell, set `shellHook` to `false` and follow zoxide's own instructions.
