Type a few letters of any command you ever ran to find it. This template installs Atuin, which makes your shell history searchable: hit Ctrl-R (or the up arrow) to see a list of all commands you ever ran, newest first, with the folder you ran it in, how long ago, and whether it worked. Your existing history is imported.

Your shell already keeps track of commands, but only for the last few thousand and each terminal can overwrite the other's. Atuin replaces this with a small database on your computer, and Ctrl-R switches between searching all commands, or just those on this computer, this terminal or the folder you're in. Atuin can also sync your history between computers, encrypted, with a free account.

The template asks three questions: if you want the up arrow to open the search, if you want Enter to immediately run the command you selected, and if you want to import your current history.

### What it does

1. **Install Atuin.** On a Mac it uses Homebrew, on Arch it uses pacman. On other Linux systems Codify downloads the newest release from Atuin's GitHub page into `/usr/local/bin`, which asks for your password.
   ```bash
   brew install atuin
   ```

2. **Hook it into your shell** by adding this line to the end of your `.zshrc` or `.bashrc`, where Atuin wants it so its key bindings win:
   ```bash
   eval "$(atuin init zsh)"    # bash gets "atuin init bash"
   ```

3. **Import your history** from `~/.zsh_history` or `~/.bash_history` (if you said yes). On a brand new computer there may be nothing to import yet, and that's fine.
   ```bash
   atuin import auto
   ```

4. **Set your preferences** with `atuin config set`, which keeps the comments in Atuin's `config.toml`. With the recommended answers:
   ```toml
   bind_up_arrow = true   # false keeps the shell's own up arrow
   enter_accept = true    # false puts the command on the prompt to edit first
   style = "compact"
   show_preview = true    # shows the whole command when it's too long for the list
   ```

To sync, run `atuin register` once, or `atuin login` on your second computer. The template does not create an account for you.

### Uninstalling

Running `codify uninstall @codify/shell-history` removes these settings from `config.toml`, removes the line from your shell startup file and uninstalls Atuin. Your history database is left in place at `~/.atuin` (`~/.local/share/atuin` on older installs), so if you install Atuin again, your history will be restored. If you want to remove your history database, you can delete the folder.
