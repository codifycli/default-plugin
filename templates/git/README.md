Git is the program developers use to track changes to their code. Each change you save with Git is called a commit, and every commit records who made it with a name and an email address. Git asks for both before your first commit, and sites like GitHub use the email to link your commits to your account.

This template installs Git if it's missing and sets your name and email once for every project on this computer. It can also add short aliases for the Git commands you type most.

### What it does

1. **Installs Git** if it isn't on your computer yet.

2. **Sets your name and email** for every project on this computer. Git saves them in `~/.gitconfig` (`~` is your home folder).
   ```bash
   git config --global user.name "Ada Lovelace"
   git config --global user.email "ada@example.com"
   ```

3. **Adds Git aliases** if you said yes to that question: `gs` for `git status`, `ga` for `git add`, `gc` for `git commit -m`, `gp` for `git push`, `gl` for a compact log, `gco` for `git checkout` and `gb` for `git branch`. Each one is a line in your shell's startup file (`~/.zshrc` or `~/.bashrc`), like this one:
   ```bash
   alias gs='git status'
   ```

### Uninstalling

`codify uninstall @codify/git` clears your Git name and email and removes the aliases it added. On Linux it also uninstalls Git. On a Mac, Git comes with Apple's Command Line Tools, so it stays.

To connect this computer to GitHub too, with the GitHub CLI logged in and an SSH key on your account, use [Git + GitHub setup](https://codifycli.com/templates/codify/github). It includes this template.
