Every Git repository can run a script right before a commit is made, called a hook. pre-commit is a tool that fills that hook with checks: a list in `.pre-commit-config.yaml` says which ones, and pre-commit runs them on the files you're about to commit. When a check fails or fixes a file, the commit stops so you can look at it. Teams use it so a stray API key or a broken config file is caught on your own computer, before anyone else sees it.

This template installs pre-commit and turns it on in one of your repositories. It asks which repository, whether to scan for secrets with gitleaks, and whether to lint Python with Ruff.

### Before you apply

The folder you pick has to be a Git repository already: one you cloned, or one where you ran `git init`.

### What it does

1. **Installs pre-commit** with Homebrew on a Mac, or with apt, dnf or pacman on Linux.
   ```bash
   brew install pre-commit
   ```
2. **Writes a starter config** to `.pre-commit-config.yaml` in your repository, but only when it has none. A config that's already there stays exactly as it is. The starter config always cleans up trailing spaces, makes every file end with a newline, checks that YAML files parse and stops files over 500 KB. If you said yes to secrets it adds gitleaks, and for Python it adds Ruff's linter and formatter. With both, the file is:
   ```yaml
   repos:
     - repo: https://github.com/pre-commit/pre-commit-hooks
       rev: v5.0.0
       hooks:
         - id: trailing-whitespace
         - id: end-of-file-fixer
         - id: check-yaml
         - id: check-added-large-files
     - repo: https://github.com/astral-sh/ruff-pre-commit
       rev: v0.11.4
       hooks:
         - id: ruff
           args: [--fix]
         - id: ruff-format
     - repo: https://github.com/gitleaks/gitleaks
       rev: v8.26.0
       hooks:
         - id: gitleaks
   ```
   The versions are fixed releases. `pre-commit autoupdate` moves them to the newest ones.
3. **Installs the hook** in the repository, which writes `.git/hooks/pre-commit`:
   ```bash
   cd ~/projects/my-app
   pre-commit install
   ```

The first commit afterwards takes a while, because pre-commit downloads each check into `~/.cache/pre-commit`. To check the files that are already in the repository, run `pre-commit run --all-files`. `git commit --no-verify` skips the checks for one commit when you really need it.

Commit `.pre-commit-config.yaml` too. Everyone else who clones the repository then only needs to run `pre-commit install` once.

### Uninstalling

`codify uninstall @codify/pre-commit` runs `pre-commit uninstall` in the repository, which deletes the hook, and then removes pre-commit. `.pre-commit-config.yaml` stays, since it belongs to the repository, and so does the download cache in `~/.cache/pre-commit` (`pre-commit clean` before uninstalling deletes it).
