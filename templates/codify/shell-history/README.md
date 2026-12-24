Find any command you've run before by typing a few letters of it. This template installs Atuin, which turns your shell history into a search: press Ctrl-R (or the up arrow) and you see every command you ever ran, newest first, with the folder it ran in, how long ago and whether it worked. Your existing history comes along.

Your shell already remembers commands, but only the last few thousand, one terminal can overwrite another's, and Ctrl-R shows one match at a time. Atuin keeps them all in a small database on your computer instead. While searching, Ctrl-R switches between every command, the ones from this computer, this terminal or the folder you're in. With a free account it can also sync your history, encrypted, between your computers.

The template asks three questions: whether the up arrow opens the search, whether Enter runs the command you picked straight away, and whether to import the history you have now.

### What it does

1. **Installs Atuin.** On a Mac with Homebrew, on Arch with pacman. On other Linux systems Codify downloads the newest release from Atuin's GitHub page into `/usr/local/bin`, which asks for your password.
   ```bash
   brew install atuin
   ```

2. **Hooks it into your shell** by adding this line to the end of your `.zshrc` or `.bashrc`, where Atuin wants it so its key bindings win:
   ```bash
   eval "$(atuin init zsh)"    # bash gets "atuin init bash"
   ```

3. **Imports your history** from `~/.zsh_history` or `~/.bash_history` (if you said yes). On a brand new computer there may be nothing to import yet, and that's fine.
   ```bash
   atuin import auto
   ```

4. **Sets your preferences** with `atuin config set`, which keeps the comments in Atuin's `config.toml`. With the recommended answers:
   ```toml
   bind_up_arrow = true   # false keeps the shell's own up arrow
   enter_accept = true    # false puts the command on the prompt to edit first
   style = "compact"
   show_preview = true    # shows the whole command when it's too long for the list
   ```

To sync, run `atuin register` once, or `atuin login` on your second computer. The template doesn't make an account for you.

### Uninstalling

`codify uninstall @codify/shell-history` takes these settings back out of `config.toml`, removes the line from your shell startup file and uninstalls Atuin. Your history database stays in `~/.atuin` (`~/.local/share/atuin` on older installs), so installing Atuin again brings it all back. Delete that folder yourself if you want it gone.
