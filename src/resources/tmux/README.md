# tmux

[tmux](https://github.com/tmux/tmux/wiki) is a terminal multiplexer: it lets you create several panes and tabs (tmux calls them windows) in a single terminal window and keep them running in a session that you can detach and reattach to later. It lets you keep an editor, a shell and a server log running side by side, and it's very useful on remote machines, where you want to keep things running even when you're disconnected.

tmux is famously awkward out of the box: the prefix key is Ctrl-B, the mouse does nothing, windows are numbered from 0 and the scrollback is short. This resource installs tmux, fixes those with a few settings, and installs plugins with TPM, the tmux plugin manager.

## How it works

```json
{
  "type": "tmux",
  "prefix": "C-a",
  "mouse": true,
  "baseIndex": 1,
  "historyLimit": 50000,
  "viMode": true,
  "plugins": ["tmux-plugins/tmux-sensible", "tmux-plugins/tmux-resurrect"]
}
```

tmux is installed with your package manager (Homebrew on macOS, apt, dnf or pacman on Linux). Codify writes the settings into a marked block at the end of `~/.tmux.conf`, or `~/.config/tmux/tmux.conf` if that's the only one you have. Any lines outside the block are yours and untouched by Codify. The config above writes:

```tmux
# >>> codify tmux >>>
set -g prefix C-a
unbind C-b
bind C-a send-prefix
set -g mouse on
set -g base-index 1
setw -g pane-base-index 1
set -g history-limit 50000
setw -g mode-keys vi
# plugins
set -g @plugin 'tmux-plugins/tpm'
set -g @plugin 'tmux-plugins/tmux-sensible'
set -g @plugin 'tmux-plugins/tmux-resurrect'
run '~/.tmux/plugins/tpm/tpm'
# <<< codify tmux <<<
```

Any additional settings go in `extraConfig`, which is written as is into the block. If tmux is running, Codify reloads the file with `tmux source-file` to make the change take effect immediately.

If `plugins` is not empty, Codify will clone [TPM](https://github.com/tmux-plugins/tpm) into `~/.tmux/plugins/tpm` using git and run its installer, which will clone each plugin beside it. Manually:

```bash
git clone --depth 1 https://github.com/tmux-plugins/tpm ~/.tmux/plugins/tpm
~/.tmux/plugins/tpm/bin/install_plugins
```

TPM expects the `run` line to be the last line tmux reads. If you add lines after Codify's block, put them above the block or move the block down. Removing a plugin from the list deletes its folder.

## Destroying

Destroying removes Codify's block from your tmux config (and deletes the file if nothing else was in it), deletes the plugins it installed and TPM, and uninstalls tmux with your package manager. Sessions that are still running keep running until you close them. Sessions saved by tmux-resurrect in `~/.local/share/tmux/resurrect` stay.

## Notes

- The prefix is written as tmux names keys: `C-a` is Ctrl-A, `M-a` is Alt-A (Option-A on a Mac, when your terminal sends Option as Meta).
- Some Linux servers come with tmux already installed. Destroying this resource uninstalls it there too.
- tmux-continuum, which saves sessions every 15 minutes and can restore them when tmux starts, needs `set -g @continuum-restore 'on'` in `extraConfig` for the restore part.
