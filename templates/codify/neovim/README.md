Neovim is a code editor that runs inside your terminal. It's a fork of Vim, so you use the keyboard instead of the mouse to edit code, and it starts up instantly even on a big project. It's nearly empty out of the box though, and assembling plugins for file search, code completion and syntax highlighting by hand takes a long evening.

A starter configuration gives you that first evening for free. LazyVim makes Neovim feel like an IDE from the first start. kickstart.nvim is a single `init.lua` with comments on every line, for people who want to build their own setup.

This template installs the current Neovim with your chosen starter and the tools needed to work with the starter on day one. It asks for the starter you want, whether to install a font with icons and whether to make Neovim your default editor, and can also install Git and GitHub, an AI coding agent and a couple of shell aliases.

### What it does

1. **Install what the starter needs.** Plugins download with git, syntax parsers are compiled with a C compiler, and file search uses ripgrep and fd. On a Mac git and the compiler come with Apple's command line tools, and the rest comes from Homebrew. On Linux your package manager installs them all, with gcc for the compiler.
   ```bash
   brew install ripgrep fd                                            # macOS
   sudo apt install git curl unzip ripgrep fd-find build-essential    # Debian and Ubuntu
   ```

2. **Install a font with icons** (if you said yes): JetBrains Mono Nerd Font, a coding font with the file and git icons the starters show. You choose it in your terminal's settings afterwards.

3. **Install Neovim.** On a Mac it uses `brew install neovim`, and on Arch it uses `pacman`. Debian and Ubuntu ship a Neovim too old for LazyVim (Ubuntu 24.04 has 0.9.5, LazyVim needs 0.11.2), so on Linux systems other than Arch Codify installs Neovim's own build the way its install guide describes. This step asks for your password:
   ```bash
   sudo mkdir -p /opt/nvim
   sudo tar -xzf nvim-linux-x86_64.tar.gz -C /opt/nvim --strip-components=1
   sudo ln -sf /opt/nvim/bin/nvim /usr/local/bin/nvim
   ```
   If an older `nvim` from your package manager is already installed, the apply stops and asks you to remove it first.

4. **Put the starter in `~/.config/nvim`** (`~` is your home folder). A config already there is moved to `~/.config/nvim.bak`, and the folders holding its plugins (`~/.local/share/nvim`, `~/.local/state/nvim`, `~/.cache/nvim`) get a `.bak` name too. Then the starter is downloaded from GitHub without its git history, so the config is yours to change and commit. For LazyVim that's the same as:
   ```bash
   mv ~/.config/nvim ~/.config/nvim.bak
   git clone https://github.com/LazyVim/starter ~/.config/nvim
   rm -rf ~/.config/nvim/.git
   ```
   Skipped if you picked None.

5. **Make Neovim your default editor** (if you said yes). Git then opens it for commit messages, and so do `crontab -e` and `sudoedit`. These lines go in your `.zshrc` or `.bashrc`, replacing any `EDITOR` or `VISUAL` line already there:
   ```bash
   export EDITOR=nvim
   export VISUAL=nvim
   ```

6. **Set up Git and GitHub** (if you asked) with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template: your name and email on commits, a GitHub CLI login and an SSH key on your GitHub account.

7. **Install an AI coding agent** if you picked one, Claude Code or Codex, to run in a terminal next to Neovim.

8. **Add shell aliases** if you asked: `v` for `nvim` and `vconf` to open your Neovim config.

When you first run `nvim`, the starter will download its plugins. This takes a minute. Press Space in LazyVim and wait to see what you can do, and `:q` quits.

### Uninstalling

`codify uninstall @codify/neovim` removes the `EDITOR` and `VISUAL` lines and uninstalls Neovim the way Codify installed it (Homebrew, pacman, or deleting `/opt/nvim` and the link in `/usr/local/bin`). The config in `~/.config/nvim`, its plugins and any `.bak` folders remain, so copy anything you want to keep before deleting them by hand.
