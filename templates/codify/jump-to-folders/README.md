In a terminal, you change folders with `cd` and a path, e.g. `cd ~/code/work/billing-service`. Typing those long paths over and over gets old fast. zoxide learns the folders you visit and how frequently, so you can type `z bill` from anywhere and it takes you to `~/code/work/billing-service`. It picks the folder you use most whose path matches what you typed.

This template installs and configures zoxide for zsh or bash. It asks whether you want a separate `z` command or want `cd` itself to jump, and whether to add a picker for when several folders match.

### What it does

1. **Install fzf** if you want the picker. fzf is a fuzzy finder: `zi bill` (or `cdi bill`) shows every folder matching "bill" and you choose one with the arrow keys. Only the program is installed. fzf's own key bindings are left out, and its list opens under your prompt instead of full screen:
   ```bash
   export FZF_DEFAULT_OPTS='--height 40% --layout reverse --border'
   ```

2. **Next comes zoxide.** On macOS it comes from Homebrew. On Linux Codify downloads the newest release from GitHub into `/usr/local/bin` (Arch gets it from pacman), because some distributions package a version too old for this setup.

3. **Hook zoxide into your shell** by adding a line at the end of `~/.zshrc` or `~/.bashrc` (`~` is your home folder). With `z` it is:
   ```bash
   eval "$(zoxide init zsh)"
   ```
   With Replace cd it becomes `eval "$(zoxide init zsh --cmd cd)"`. `cd` then still goes into folders that exist where you are, and jumps when the name isn't one of them.

When you first install zoxide, its list is empty. It learns as you use `cd`, so give it a few visits before you jump. If you used `z` or autojump before, `zoxide import --from z ~/.z` brings over what they learned.

If you use Oh My Zsh with its `z` plugin, zoxide's `z` replaces it once the new line runs. You can take `z` out of your plugins.

### Uninstalling

`codify uninstall @codify/jump-to-folders` removes the line from your shell startup file and uninstalls zoxide and fzf. The list of folders zoxide learned is kept (in `~/.local/share/zoxide`, or `~/Library/Application Support/zoxide` on macOS), so installing it again picks up where you left off.
