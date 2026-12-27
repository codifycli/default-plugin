# neovim

[Neovim](https://neovim.io) is a code editor that runs inside your terminal. It's a fork of Vim, so you move around and edit with the keyboard instead of the mouse, and you configure it with Lua files that you can share between computers. Out of the box Neovim is close to empty, so most people start from a ready made configuration: [LazyVim](https://www.lazyvim.org) makes it close to an IDE, with file search, code completion and language servers, and [kickstart.nvim](https://github.com/nvim-lua/kickstart.nvim) is a single file with explanations for every line, so you can build your own configuration.

This resource installs the current Neovim, can make Neovim the editor other programs open, and can put one of those two starters in `~/.config/nvim`.

## How it works

```json
{
  "type": "neovim",
  "starter": "lazyvim",
  "defaultEditor": true
}
```

Codify installs Neovim with Homebrew on macOS and pacman on Arch Linux. Debian and Ubuntu have an older Neovim than what LazyVim supports (0.7.2 in Debian 12 and 0.9.5 in Ubuntu 24.04), so Codify downloads Neovim's own build from GitHub and follows their install guide on other Linux distributions. This step requires your password:

```bash
sudo mkdir -p /opt/nvim
sudo tar -xzf nvim-linux-x86_64.tar.gz -C /opt/nvim --strip-components=1
sudo ln -sf /opt/nvim/bin/nvim /usr/local/bin/nvim
```

`starter` downloads a starter from GitHub and unpacks it to `~/.config/nvim` (or `$XDG_CONFIG_HOME/nvim`), removing its git history so that you can change the config. It first moves whatever was in that folder to `~/.config/nvim.bak` (`nvim.bak.2` if already taken), plus `~/.local/share/nvim`, `~/.local/state/nvim` and `~/.cache/nvim` which store the old config's plugins. This is the backup that LazyVim's install guide asks for. A starter is recognized by its files, so a hand-installed LazyVim also counts. Changing `starter` moves the current config to a backup and unpacks the other one.

LazyVim requires Neovim 0.11.2 or later. If your package manager provides an older `nvim` on your PATH, the apply aborts and asks you to remove it.

On first launch of `nvim`, the starter installs its plugins with git and builds syntax parsers with a C compiler. Without them, Neovim opens with errors. macOS includes both with the Xcode Command Line Tools. On Linux, install `git` and `gcc` (see the [git](https://codifycli.com/resources/git) and [gcc](https://codifycli.com/resources/gcc) resources). LazyVim uses `ripgrep` and `fd` for file search if they are installed, and requires a font from [nerd-fonts](https://codifycli.com/resources/nerd-fonts) for icons.

`defaultEditor` adds the following lines to your `.zshrc` or `.bashrc`, replacing any existing `EDITOR` or `VISUAL` line:

```bash
export EDITOR=nvim
export VISUAL=nvim
```

`crontab -e`, `sudoedit`, and Git commit messages all use Neovim.

## Destroying

Destroying removes the `EDITOR` and `VISUAL` lines pointing at Neovim, and uninstalls Neovim as Codify installed it: via `brew uninstall`, `pacman -R`, or by removing `/opt/nvim` and the `/usr/local/bin/nvim` link. Neovim installed by other means is left alone. Your configuration in `~/.config/nvim` and downloaded plugins are kept.

## Notes

- Type `:q` and press Enter to quit. LazyVim shows the keys it supports when you press Space and wait a moment.
- Run `:checkhealth` in Neovim (`:LazyHealth` in LazyVim) to see what's missing on your computer.
- Removing `starter` from your config doesn't touch `~/.config/nvim`. It stays as it is.
