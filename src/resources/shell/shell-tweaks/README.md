# shell-tweaks

Your shell (zsh on macOS, usually bash on Linux) reads a startup file, `~/.zshrc` or `~/.bashrc`, every time you open a terminal. Most people end up copying the same few lines into it from a dotfiles repo or a blog post: a prompt that shows where you are and which git branch you're on, a longer history, arrow keys that search that history.

This resource turns those on with yes/no options. It writes plain shell code and installs nothing, so there's no starship or oh-my-zsh to keep updated.

## How it works

```json
[
  {
    "type": "shell-tweaks",
    "showPath": true,
    "showGitBranch": true,
    "showExitStatus": true,
    "betterHistory": true,
    "historySearch": true,
    "smartCompletion": true
  }
]
```

With everything on, the prompt looks like `~/code/app (main*) ❯`. The folder is cyan, the branch is magenta with `*` for unstaged and `+` for staged changes, and the arrow turns red when the last command failed.

| Option | zsh | bash |
|---|---|---|
| `showPath` | `%~` in `PROMPT` | `\w` in `PS1` |
| `showGitBranch` | `vcs_info` | `git symbolic-ref` and `git diff --quiet` before each prompt |
| `showExitStatus` | `%(?..)` in `PROMPT` | `$?` read by a `PROMPT_COMMAND` function |
| `betterHistory` | 100,000 entries, `SHARE_HISTORY`, `HIST_IGNORE_ALL_DUPS` | 100,000 entries, `histappend`, `history -a; history -n` before each prompt |
| `historySearch` | ↑/↓ bound to `up-line-or-beginning-search` | ↑/↓ bound to `history-search-backward` / `forward` |
| `smartCompletion` | case-insensitive matching and a menu you move through with the arrows | case-insensitive matching, Tab cycles through the matches |

Codify writes all of it into one block at the end of the startup file, between `# >>> codify shell-tweaks >>>` and `# <<< codify shell-tweaks <<<`. Each option in the block has a `# codify:<option>` comment, which is how Codify reads back what's on. Every apply rewrites the whole block, so edit the config rather than the block.

Options you leave out of the config stay as they are. Set an option to `false` to turn it off. The prompt options share one prompt: when all three are off, Codify doesn't touch your prompt at all.

Open a new terminal (or run `source ~/.zshrc`) to see the changes.

## Destroying

Destroying removes the block, and the shell goes back to what the rest of your startup file sets up. History already written to `~/.zsh_history` or `~/.bash_history` stays.

## Notes

- If starship, Powerlevel10k, Oh My Posh, Spaceship, pure, an oh-my-zsh theme, an Oh My Bash theme or a Prezto theme already draws your prompt, `showPath`, `showGitBranch` and `showExitStatus` are skipped with a warning and the other options still apply. Once that tool is gone, the next apply writes the prompt. With oh-my-zsh, set `ZSH_THEME=""` to use the Codify prompt.
- On a Mac without the Command Line Tools, `git` only opens an install dialog, so the branch stays hidden until they're installed (see [xcode-tools](https://codifycli.com/resources/xcode-tools)).
- Only zsh and bash are supported. With fish or another shell, the apply fails with an error.
- For your own shortcuts, use [aliases](https://codifycli.com/resources/aliases). For environment variables, use [env-vars](https://codifycli.com/resources/env-vars).
