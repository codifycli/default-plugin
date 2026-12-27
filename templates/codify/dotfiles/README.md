Set up a new computer with your existing settings. This template installs chezmoi, clones your dotfiles repository, and applies your editor, Git and shell settings to your home folder. If your dotfiles repository is private, the template first connects the computer to GitHub so it can clone the repository.

Your "dotfiles" are the files in your home folder starting with a dot, like `.gitconfig` for Git or `.zshrc` for your shell (`~` means your home folder). People often store them in a Git repository, usually called `dotfiles`, so they can use them on all their computers. A popular tool for this is chezmoi, which copies files from the repository to where they belong, can fill in machine-specific differences (a Mac only setting, a work email), and tracks what it wrote.

The template will ask you for the repository, whether it's private, and if you want to write the files immediately.

### What it does

1. **Connects to GitHub** (private repositories only) with [@codify/github](https://codifycli.com/templates/codify/github). It sets your Git name and email, logs the GitHub CLI in through the browser, creates an SSH key and adds it to your GitHub account. This step is skipped for a public repository, which downloads over HTTPS without a login.

2. **Installs chezmoi.** On a Mac it uses Homebrew, and on Arch it uses pacman. On other Linux systems Codify downloads the newest release from chezmoi's GitHub page into `/usr/local/bin`, which asks for your password.
   ```bash
   brew install chezmoi
   ```

3. **Downloads your dotfiles and writes them into place.** chezmoi clones the repository into `~/.local/share/chezmoi`, then copies each file into your home folder. `octocat` is short for `github.com/octocat/dotfiles`. A private repository is cloned over SSH (`--ssh`). If your dotfiles ask questions the first time, like your email, you answer them in the terminal. chezmoi also asks before it overwrites a file you already have that is different.
   ```bash
   chezmoi init --apply octocat
   ```
   If you chose not to write them right away, only the clone happens (`chezmoi init octocat`). Then `chezmoi diff` shows what would change and `chezmoi apply` writes it.

Afterward, `chezmoi update` pulls in changes you pushed from another computer, `chezmoi add ~/.vimrc` starts tracking another file and `chezmoi cd` opens the repository so you can commit and push.

### Before you apply

Your dotfiles must be in a repository readable by chezmoi, meaning that the files are named the chezmoi way, with `dot_` instead of the leading dot (`dot_zshrc` becomes `~/.zshrc`). If you don't have one, run `chezmoi init`, then `chezmoi add ~/.zshrc ~/.gitconfig`, then push the folder that `chezmoi cd` opens to a new GitHub repository.

### Uninstalling

`codify uninstall @codify/dotfiles` runs `chezmoi purge` to delete `~/.local/share/chezmoi` and chezmoi's own config, then uninstalls chezmoi. It leaves the dotfiles it created in your home folder, and leaves your repository on GitHub. If there are unpushed changes in the downloaded copy, it is kept. If you used a private repository, the GitHub part is undone as described on [@codify/github](https://codifycli.com/templates/codify/github).
