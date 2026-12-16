# neovim

[Neovim](https://neovim.io) is a code editor that runs inside your terminal. It grew out of Vim, so you move around and edit with the keyboard instead of the mouse, and it's set up with Lua files you can share between computers. A plain Neovim is close to empty, which is why most people start from a ready made configuration: [LazyVim](https://www.lazyvim.org) turns it into something close to an IDE, with file search, code completion and language servers, and [kickstart.nvim](https://github.com/nvim-lua/kickstart.nvim) is a single file that explains every line so you can build your own.

This resource installs the current Neovim, can put one of those two starters in `~/.config/nvim`, and can make Neovim the editor other programs open.

## How it works

```json
{
  "type": "neovim",
  "starter": "lazyvim",
  "defaultEditor": true
}
```

On macOS Codify installs Neovim with Homebrew, and on Arch Linux with pacman. Debian and Ubuntu package an older Neovim than LazyVim supports (Ubuntu 24.04 has 0.9.5, Debian 12 has 0.7.2), so on other Linux distributions Codify downloads Neovim's own build from GitHub and does what its install guide says. That step asks for your password:

```bash
sudo mkdir -p /opt/nvim
sudo tar -xzf nvim-linux-x86_64.tar.gz -C /opt/nvim --strip-components=1
sudo ln -sf /opt/nvim/bin/nvim /usr/local/bin/nvim
```

`starter` downloads the starter from GitHub and unpacks it into `~/.config/nvim` (or `$XDG_CONFIG_HOME/nvim`) without its git history, so the config is yours to change. Whatever was in that folder is moved to `~/.config/nvim.bak` first (`nvim.bak.2` when that's taken), and so are `~/.local/share/nvim`, `~/.local/state/nvim` and `~/.cache/nvim`, which hold the old config's plugins. This is the backup LazyVim's install guide asks for. Codify recognizes a starter from its files, so a LazyVim you set up by hand counts too. Changing `starter` moves the current config to a backup and unpacks the other one.

LazyVim needs Neovim 0.11.2 or newer. If an older `nvim` from your package manager is on your PATH, the apply stops and tells you to remove it.

The first time you open `nvim` the starter downloads its plugins with git and builds syntax parsers with a C compiler. Without them Neovim opens with errors. On macOS both come with the Xcode Command Line Tools; on Linux install `git` and `gcc` (the [git](https://codifycli.com/resources/git) and [gcc](https://codifycli.com/resources/gcc) resources do this). LazyVim's file search also uses `ripgrep` and `fd` when they're installed, and its icons need a font from [nerd-fonts](https://codifycli.com/resources/nerd-fonts).

`defaultEditor` adds these lines to your `.zshrc` or `.bashrc`, replacing any `EDITOR` or `VISUAL` line already there:

```bash
export EDITOR=nvim
export VISUAL=nvim
```

Git then opens Neovim for commit messages, and so do `crontab -e` and `sudoedit`.

## Destroying

Destroying removes the `EDITOR` and `VISUAL` lines when they point at Neovim, then uninstalls Neovim the way Codify installed it: `brew uninstall`, `pacman -R`, or deleting `/opt/nvim` and the `/usr/local/bin/nvim` link. A Neovim you installed another way stays. Your configuration in `~/.config/nvim` and the downloaded plugins are kept.

## Notes

- Type `:q` and press Enter to quit. LazyVim shows the keys it supports when you press Space and wait a moment.
- Run `:checkhealth` in Neovim (`:LazyHealth` in LazyVim) to see what's missing on your computer.
- Removing `starter` from your config doesn't touch `~/.config/nvim`. It stays as it is.
