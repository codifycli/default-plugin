Set up a new computer with the settings you already like. This template installs chezmoi, downloads your dotfiles repository and writes your shell, Git and editor settings into your home folder. If the repository is private, it also connects the computer to GitHub first so the download works.

Dotfiles are the settings files in your home folder whose names start with a dot, like `.zshrc` for your shell or `.gitconfig` for Git (`~` is your home folder). Many people keep theirs in a Git repository, usually called `dotfiles`, so they can bring them to every computer. chezmoi is a popular tool for that: it copies the files from the repository into place, can fill in what differs per machine (a work email, a Mac only setting) and keeps track of what it wrote.

The template asks for your repository, whether it's private and whether to write the files right away.

### What it does

1. **Connects to GitHub** (private repositories only) with [@codify/github](https://codifycli.com/templates/codify/github): it sets your Git name and email, logs the GitHub CLI in through the browser, creates an SSH key and adds it to your GitHub account. Skipped for a public repository, which downloads over HTTPS without a login.

2. **Installs chezmoi.** On a Mac with Homebrew, on Arch with pacman. On other Linux systems Codify downloads the newest release from chezmoi's GitHub page into `/usr/local/bin`, which asks for your password.
   ```bash
   brew install chezmoi
   ```

3. **Downloads your dotfiles and writes them into place.** chezmoi clones the repository into `~/.local/share/chezmoi`, then copies each file into your home folder. `octocat` is short for `github.com/octocat/dotfiles`. A private repository is cloned over SSH (`--ssh`). If your dotfiles ask questions the first time, like your email, you answer them in the terminal. chezmoi also asks before it overwrites a file you already have that is different.
   ```bash
   chezmoi init --apply octocat
   ```
   If you chose not to write them right away, only the clone happens (`chezmoi init octocat`). Then `chezmoi diff` shows what would change and `chezmoi apply` writes it.

After that, `chezmoi update` pulls in changes you pushed from another computer, `chezmoi add ~/.vimrc` starts tracking another file and `chezmoi cd` opens the repository so you can commit and push.

### Before you apply

You need a dotfiles repository that chezmoi can read: files named the chezmoi way, with `dot_` in place of the leading dot (`dot_zshrc` becomes `~/.zshrc`). If you're starting from scratch, run `chezmoi init`, then `chezmoi add ~/.zshrc ~/.gitconfig`, and push the folder `chezmoi cd` opens to a new GitHub repository.

### Uninstalling

`codify uninstall @codify/dotfiles` runs `chezmoi purge`, which deletes `~/.local/share/chezmoi` and chezmoi's own config, then uninstalls chezmoi. The dotfiles it wrote into your home folder stay, and so does your repository on GitHub. If the downloaded copy has changes you haven't pushed, it is kept. With a private repository, the GitHub part is undone as described on [@codify/github](https://codifycli.com/templates/codify/github).
