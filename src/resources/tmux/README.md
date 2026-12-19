# tmux

[tmux](https://github.com/tmux/tmux/wiki) is a terminal multiplexer: it splits one terminal window into panes and tabs (tmux calls them windows), and keeps them running in a session you can detach from and come back to later. People use it to keep a server log, an editor and a shell side by side, and on remote machines, where a dropped SSH connection would otherwise kill whatever was running.

Out of the box tmux is famously awkward: the prefix key is Ctrl-B, the mouse does nothing, windows are numbered from 0 and the scrollback is short. This resource installs tmux, fixes those with a few settings, and installs plugins with TPM, the tmux plugin manager.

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

tmux is installed with your package manager (Homebrew on macOS, apt, dnf or pacman on Linux). The settings are written to a marked block at the end of `~/.tmux.conf`, or `~/.config/tmux/tmux.conf` if that's the only one you have. Lines outside the block are yours and Codify doesn't touch them. The config above writes:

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

Anything else you want in there goes in `extraConfig`, which is written into the block as is. When tmux is already running, Codify reloads the file with `tmux source-file` so the change shows up straight away.

When `plugins` isn't empty, Codify clones [TPM](https://github.com/tmux-plugins/tpm) into `~/.tmux/plugins/tpm` with git and runs its installer, which clones each plugin next to it. By hand:

```bash
git clone --depth 1 https://github.com/tmux-plugins/tpm ~/.tmux/plugins/tpm
~/.tmux/plugins/tpm/bin/install_plugins
```

TPM wants its `run` line to be the last line tmux reads, so if you add your own lines after Codify's block, keep them above it or move the block down. Taking a plugin out of the list deletes its folder.

## Destroying

Destroying removes Codify's block from your tmux config (and deletes the file if nothing else was in it), deletes the plugins it installed and TPM, and uninstalls tmux with your package manager. Sessions that are still running keep running until you close them. Sessions saved by tmux-resurrect in `~/.local/share/tmux/resurrect` stay.

## Notes

- The prefix is written as tmux names keys: `C-a` is Ctrl-A, `M-a` is Alt-A (Option-A on a Mac, when your terminal sends Option as Meta).
- Some Linux servers come with tmux already installed. Destroying this resource uninstalls it there too.
- tmux-continuum, which saves sessions every 15 minutes and can restore them when tmux starts, needs `set -g @continuum-restore 'on'` in `extraConfig` for the restore part.
