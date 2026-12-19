A new terminal is plain on purpose: a bare prompt, a short history that each window keeps to itself, and tab completion that gives up when you get the case wrong. Fixing that by hand means copying snippets into `~/.zshrc` (`~` is your home folder), cloning a few plugins and hoping they load in the right order.

This template does it in one go. It asks how your prompt should look: Oh My Zsh, the popular framework for zsh, with suggestions from your history and syntax highlighting, or a light prompt that shows the folder and git branch without installing anything. It can also improve history and completion, load each project's `.env` file when you `cd` into it, and add a few aliases. Your own lines in `~/.zshrc` and `~/.bashrc` stay.

### What it does

1. **Installs Oh My Zsh**, if you picked it. Codify clones it into `~/.oh-my-zsh` (it doesn't run the official installer, which replaces your `~/.zshrc`) and adds a marked block at the top of `~/.zshrc`. You get the `robbyrussell` theme, the `git` and `z` plugins (`z proj` jumps to a folder you've visited), zsh-autosuggestions, which suggests the rest of a command in grey (press → to accept), and zsh-syntax-highlighting, which turns a mistyped command red before you press enter.
   ```sh
   # Oh My Zsh (managed by Codify)
   export ZSH="$HOME/.oh-my-zsh"
   ZSH_THEME="robbyrussell"
   plugins=(git z zsh-autosuggestions zsh-syntax-highlighting)
   source $ZSH/oh-my-zsh.sh
   # End of Oh My Zsh
   ```
   Oh My Zsh needs zsh, the default shell on macOS. Most Linux systems start bash: switch with `chsh -s $(which zsh)` and log in again.

2. **Adds the simple prompt and the history and completion settings** you asked for, in one block at the end of your startup file between `# >>> codify shell-tweaks >>>` and `# <<< codify shell-tweaks <<<`. The simple prompt looks like `~/code/app (main*) ❯`, with the arrow turning red after a command fails. Better history keeps 100,000 commands shared between open windows, the up and down arrows search history for what you've already typed, and tab completion ignores upper and lower case.

3. **Installs direnv**, if you asked for it. It loads a project's variables from `.env` or `.envrc` when you enter its folder and unloads them when you leave. Codify adds `eval "$(direnv hook zsh)"` to your startup file and lets files in your projects folder load without `direnv allow`. Anywhere else direnv still waits for you to approve a file first, so a repository from a stranger can't run commands in your shell.

4. **Adds shell aliases**, if you asked: `ll` and `la` for detailed file lists, `..` and `...` to go up one or two folders, `c` to clear the screen and `reload` to start your shell again after editing its settings.

Open a new terminal to see the changes.

### Uninstalling

`codify uninstall @codify/terminal-makeover` removes the Oh My Zsh block and `~/.oh-my-zsh` (anything you put in its `custom` folder by hand goes too), the shell-tweaks block, the aliases, and direnv with its hook. History you already have in `~/.zsh_history` or `~/.bash_history` stays, and so does `~/.config/direnv/direnv.toml`.
