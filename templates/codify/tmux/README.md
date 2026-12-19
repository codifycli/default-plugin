tmux lets one terminal window hold several. You can split it into panes side by side, open more windows inside it like tabs, and detach from the whole session to come back later with everything still running. That last part is why people use it on servers: when an SSH connection drops, the work inside tmux keeps going.

tmux's defaults are famously awkward, though. Every shortcut starts with Ctrl-B, the mouse does nothing, windows are numbered from 0 and everything is lost when the computer restarts. This template installs tmux and fixes those. It asks which prefix key you want, which plugins to install and whether to add a few shell aliases.

### What it does

1. **Installs tmux** with your package manager: Homebrew on a Mac, apt, dnf or pacman on Linux.
   ```bash
   brew install tmux        # macOS
   sudo apt install tmux    # Debian and Ubuntu
   ```

2. **Writes its settings** to a marked block at the end of `~/.tmux.conf` (`~` is your home folder), or `~/.config/tmux/tmux.conf` if that's the only one you have. Anything you already had in the file stays. With Ctrl-A as the prefix and the default plugins, the block is:
   ```tmux
   # >>> codify tmux >>>
   set -g prefix C-a
   unbind C-b
   bind C-a send-prefix
   set -g mouse on
   set -g base-index 1
   setw -g pane-base-index 1
   set -g history-limit 50000
   # extraConfig
   set -g renumber-windows on
   set -g @continuum-restore 'on'
   # plugins
   set -g @plugin 'tmux-plugins/tpm'
   set -g @plugin 'tmux-plugins/tmux-sensible'
   set -g @plugin 'tmux-plugins/tmux-resurrect'
   set -g @plugin 'tmux-plugins/tmux-continuum'
   run '~/.tmux/plugins/tpm/tpm'
   # <<< codify tmux <<<
   ```
   In plain words: your prefix key, the mouse turned on, windows and panes numbered from 1, 50,000 lines of scrollback per pane, and windows renumbered when you close one. With Ctrl-Space the prefix lines use `C-Space`. Keeping Ctrl-B leaves them out. If tmux is already running, it reloads the file straight away.

3. **Installs the plugins** you picked with TPM, the tmux plugin manager. TPM is downloaded with git into `~/.tmux/plugins/tpm`, and its installer downloads each plugin next to it. Pick no plugins and this step is skipped.
   ```bash
   git clone --depth 1 https://github.com/tmux-plugins/tpm ~/.tmux/plugins/tpm
   ~/.tmux/plugins/tpm/bin/install_plugins
   ```
   tmux-resurrect saves your sessions, windows and panes when you press the prefix and then Ctrl-S, and brings them back with the prefix and Ctrl-R. tmux-continuum does the saving every 15 minutes and restores your last session when tmux starts. tmux-sensible changes a handful of defaults most people want, and tmux-yank copies what you select to the system clipboard (on Linux it needs `xclip` or `wl-copy`).

4. **Adds shell aliases** if you asked for them: `ta` for `tmux attach`, `tn work` to start a session called work, and `tl` to list your sessions.

To try it, run `tmux new -s work`, press your prefix and then `%` to split the window. With the mouse turned on, tmux handles drags itself, so hold Shift to select text the usual way (Option in iTerm2, Fn in the Mac Terminal app).

### Uninstalling

`codify uninstall @codify/tmux` removes Codify's block from your tmux config (and deletes the file if nothing else was in it), deletes the plugins and TPM, removes the aliases and uninstalls tmux. Sessions that are still running stay open until you close them, and sessions saved by tmux-resurrect stay on disk (in `~/.local/share/tmux/resurrect` with recent versions). Some Linux servers come with tmux already installed: uninstalling removes it there too.
