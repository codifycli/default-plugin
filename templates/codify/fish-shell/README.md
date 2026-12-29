A shell is the program that runs in a terminal and executes the commands you type. Most Linux systems use bash as the default shell, and Macs use zsh. fish is a shell designed to be pleasant to use without configuration: it suggests the rest of a command from your history in grey as you type it, colors a command red if it doesn't exist, and completes the options of most programs from their manuals.

Installing it is not enough to switch. The system only allows changing your login shell to one listed in `/etc/shells` (Homebrew does not add its fish there), and your tools set up for zsh (Homebrew, Starship, zoxide) are not set up for fish, because fish does not read `.zshrc`. This template installs fish, makes new terminals open fish, adds plugins with fisher, and sets up the tools you choose for fish. It asks you whether to switch your login shell and which plugins and extras you want.

### What it does

1. **Installs fzf**, the fuzzy finder, if you picked the fzf.fish plugin, which uses it for its searches.
2. **Installs fish** with Homebrew on a Mac and the system's package manager on Linux.
   ```bash
   brew install fish            # macOS
   sudo apt-get install -y fish # Ubuntu and Debian
   ```
3. **Makes fish your login shell**, unless you said no. Codify adds fish to `/etc/shells` when it's missing and changes your account's shell as root, so you aren't asked for your password a second time. Terminals you open afterwards start in fish.
   ```bash
   echo /opt/homebrew/bin/fish | sudo tee -a /etc/shells
   sudo dscl . -create /Users/ada UserShell /opt/homebrew/bin/fish   # macOS
   sudo usermod -s /usr/bin/fish ada                                 # Linux
   ```
4. **Installs the plugins** you picked with fisher, fish's plugin manager. fisher is installed first, the way its README shows. The defaults are fzf.fish (Ctrl-R searches your history, Ctrl-Alt-F your files) and autopair.fish (closes brackets and quotes). You can also pick puffer-fish (`...` becomes `../..`, `!!` the last command) and nvm.fish, a Node.js version manager for fish, since the usual nvm only works in bash and zsh.
   ```fish
   curl -sL https://raw.githubusercontent.com/jorgebucaran/fisher/main/functions/fisher.fish | source && fisher install jorgebucaran/fisher
   fisher install PatrickF1/fzf.fish jorgebucaran/autopair.fish
   ```
5. **Adds Git abbreviations**, if you asked for them, to `~/.config/fish/conf.d/codify-abbreviations.fish`. Type `gco` and press space, and fish replaces it with `git checkout`, so your history shows the real command. The others are `gs`, `ga`, `gc`, `gp`, `gl` and `gb`.
   ```fish
   abbr --add --global gco 'git checkout'
   ```
6. **Puts Homebrew on fish's PATH** on a Mac, with the line Homebrew gives for fish, in `~/.config/fish/conf.d/homebrew.fish`. fish runs every file in `conf.d` when it starts. Without this, programs you installed with `brew` aren't found on Apple silicon Macs.
   ```fish
   if test -x /opt/homebrew/bin/brew
       /opt/homebrew/bin/brew shellenv fish | source
   end
   ```
7. **Sets up Starship and zoxide** if you picked them. Each is installed, set up for zsh or bash as usual, and gets a file in `conf.d` that starts it in fish: `starship init fish | source` for the prompt, `zoxide init fish | source` for the `z` command.

### Before you switch

fish doesn't read `.zshrc` or `.bashrc`. Aliases and `export` lines need to be moved to `~/.config/fish/config.fish`. fish's syntax differs in places from bash (`if test ...; ...; end` instead of `if [ ... ]; then ... fi`), but scripts starting with `#!/bin/bash` still run with bash.

Codify runs its commands using the shell in `$SHELL`. After you're in fish, use Codify from zsh or bash (type `zsh` first) to apply other templates, because most resources write their startup lines for those shells.

### Uninstalling

Run `codify uninstall @codify/fish-shell` to remove the plugins and abbreviations, restore your login shell (to the one you ran Codify from, or else zsh on a Mac and bash on Linux), remove fish from `/etc/shells` and uninstall it (also fzf, Starship and zoxide if they were installed) and delete the `conf.d` files that were written. Your `config.fish`, fisher and history in `~/.config/fish` are kept.
