Git is the program that keeps track of the changes you make to your code so you can roll back, work on multiple things at the same time and share your work on sites like GitHub. You use it by typing commands, and the commands for everyday chores are hard to remember: staging only some lines of a file, fixing a commit message from yesterday, or picking which side wins in a merge conflict.

lazygit is a visual Git client that runs in your terminal. It shows your changed files, branches, commits and stashes in side by side panels, and lets you do Git things with single keys: space to stage a file (or a line, after opening it), `c` to commit, `P` to push. It runs the regular `git` underneath, so nothing about your repositories changes, and you can still type Git commands if you want.

This template installs and configures lazygit. It asks you which editor lazygit should use to open files, and can also configure Git and an `lg` shortcut.

### What it does

1. **Sets up Git** if you said yes, with the [Git](https://codifycli.com/templates/codify/git) template. It saves your name and email on your commits and can add short aliases like `gs` for `git status`.

2. **Installs lazygit.** On a Mac it comes from Homebrew and on Arch Linux from pacman. Most Debian, Ubuntu and Fedora releases don't have it yet, so there Codify downloads the newest release from GitHub and puts the program in `/usr/local/bin`, which asks for your password.
   ```bash
   brew install lazygit                       # macOS
   curl -Lo lazygit.tar.gz https://github.com/jesseduffield/lazygit/releases/download/v0.57.0/lazygit_0.57.0_linux_x86_64.tar.gz
   tar -xzf lazygit.tar.gz lazygit
   sudo install -m 755 lazygit /usr/local/bin/lazygit
   ```

3. **Writes its settings** into `config.yml` in lazygit's config folder (`~/.config/lazygit` on Linux, `~/Library/Application Support/lazygit` on a Mac). Settings already in the file are kept. When lazygit runs a command for you, like a Git hook during a push, it normally waits for Enter before coming back, and this turns that off. If you picked VS Code, `e` on a file opens it there. Cursor has no ready-made setting in lazygit, so the template tells lazygit which command to run.
   ```yaml
   promptToReturnFromSubprocess: false
   os:
     editPreset: vscode
   ```
   For Cursor, the `os` part is:
   ```yaml
   os:
     edit: cursor -- {{filename}}
     editAtLine: cursor --goto -- {{filename}}:{{line}}
     editAtLineAndWait: cursor --wait --goto -- {{filename}}:{{line}}
     openDirInEditor: cursor -- {{dir}}
   ```

4. **Installs VS Code or Cursor** if you picked one and don't have it yet.

5. **Adds the `lg` alias** to your shell startup file (`~/.zshrc` or `~/.bashrc`) if you said yes.

In any project that uses Git, run `lazygit` (or `lg`). Press `?` to see the keys for the panel you're in.

### Uninstalling

`codify uninstall @codify/lazygit` removes the template's settings from `config.yml` (deleting the file if there's nothing else in it) and uninstalls lazygit. Anything else the template set up (the editor, the alias, the Git name and email) is removed too. Your repositories are untouched.
