Get Ctrl-R in your terminal to find any command you've run before by typing a few letters of it, in any order. This template installs fzf, a fuzzy finder many developers add to their shell, with its key bindings ready to use. It can also make file search skip what your `.gitignore` ignores and show the file you're on next to the list.

fzf takes a list, like your command history or the files in a folder, and narrows it down as you type. Once its key bindings are in your shell you get:

- **Ctrl-R** to search your command history
- **Ctrl-T** to find a file and paste its path into the command you're typing
- **Alt-C** (Option-C on a Mac) to jump into a folder
- `**` then Tab to complete paths, like `vim **<Tab>`

The template asks one question: whether to use fd and bat for file search.

### What it does

1. **Installs fd and bat** (if you said yes). fd is a faster `find` that skips files your `.gitignore` ignores, like `node_modules`. bat prints a file with syntax colors, which fzf uses for its preview. Debian and Ubuntu name them `fdfind` and `batcat`, and the template uses those names there.
   ```bash
   brew install fd bat           # macOS
   sudo apt install fd-find bat  # Debian and Ubuntu
   ```

2. **Installs fzf.** On a Mac with `brew install fzf`, on Arch with `pacman`. Debian and Ubuntu ship an fzf too old for the key bindings line in step 3 (Ubuntu 24.04 has 0.44, the line needs 0.48), so on Linux systems other than Arch Codify downloads the newest release from fzf's GitHub page and puts it in `/usr/local/bin/fzf`. That asks for your password. If an older fzf is already installed, the apply stops and asks you to remove it, so it never leaves a line that breaks your shell.

3. **Adds the key bindings** to the end of your `.zshrc` or `.bashrc`:
   ```bash
   source <(fzf --zsh)    # zsh, the default on a Mac
   eval "$(fzf --bash)"   # bash
   ```

4. **Opens fzf under your prompt** instead of taking over the whole window, with the best match at the top. With fd and bat it also lists files with fd and previews them on Ctrl-T. These lines go in the same file:
   ```bash
   export FZF_DEFAULT_OPTS='--height 40% --layout reverse --border'
   export FZF_DEFAULT_COMMAND='fd --type f --hidden --follow --exclude .git'
   export FZF_CTRL_T_COMMAND='fd --type f --hidden --follow --exclude .git'
   export FZF_CTRL_T_OPTS='--preview '\''bat --color=always --style=numbers --line-range=:300 {}'\'''
   ```
   Ctrl-T ignores `FZF_DEFAULT_COMMAND`, which is why both commands are set.

Open a new terminal after the apply. On a Mac, Alt-C only works when your terminal sends Option as Meta: turn on **Use Option as Meta key** in Terminal's profile keyboard settings, or set the left Option key to **Esc+** in iTerm2.

### Uninstalling

`codify uninstall @codify/fuzzy-finder` removes the key bindings line and the `FZF_` lines, and uninstalls fzf the way Codify installed it. Your shell history isn't touched.
