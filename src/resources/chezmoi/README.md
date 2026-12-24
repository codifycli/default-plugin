# chezmoi

Dotfiles are the settings files in your home folder whose names start with a dot: `.zshrc` for your shell, `.gitconfig` for Git, `.config/nvim` for Neovim. After a few years they hold a lot of small choices, and setting up a new computer means copying them over by hand. [chezmoi](https://www.chezmoi.io) keeps them in a Git repository (usually one called `dotfiles` on GitHub) and writes them into place on any computer with one command. Files can be templates that change per machine, and secrets can come from a password manager instead of the repository.

This resource installs chezmoi and, when you give it your repository, clones it and applies your dotfiles.

## How it works

On macOS chezmoi is installed with Homebrew, and on Arch based systems with pacman. On other Linux systems Codify downloads the newest release from GitHub into `/usr/local/bin`.

With `repository` set, Codify runs `chezmoi init`, which clones the repository into chezmoi's source folder (`~/.local/share/chezmoi`) and, unless `apply` is `false`, writes your dotfiles into your home folder:

```bash
chezmoi init --apply octocat
```

`octocat` is short for `https://github.com/octocat/dotfiles.git`. `octocat/my-dotfiles`, `gitlab.com/octocat/dotfiles` and full URLs work too, and Codify treats all the ways of writing the same repository as equal. `ssh` clones over SSH for a private repository, and `branch` picks a branch other than the default.

Many dotfiles ask a question or two the first time, like your email for `.gitconfig`. Answer them in the terminal, or ahead of time with `promptValues` (passed as `--promptString email=...`):

```json
{
  "type": "chezmoi",
  "repository": "octocat",
  "promptValues": { "email": "${{ secrets.user.EMAIL }}" }
}
```

If a dotfile already exists and differs from the repository's version, chezmoi asks whether to overwrite it.

Codify only sets up the clone. Day to day you use chezmoi itself: `chezmoi update` pulls and applies changes from the repository, `chezmoi add ~/.zshrc` starts tracking a file and `chezmoi cd` opens the source folder to commit and push.

Changing `repository` runs `chezmoi purge` and clones the new one. Codify refuses if the source folder has changes that aren't committed and pushed.

## Destroying

`codify destroy chezmoi` runs `chezmoi purge`, which deletes the source folder, chezmoi's config and its state, then uninstalls chezmoi if Homebrew, pacman or Codify's download put it there. The dotfiles it wrote into your home folder stay, and so does your repository. A source folder with changes that aren't pushed is kept, with a message.

## Notes

- A private repository over SSH needs an SSH key that your Git host knows. [ssh-key](https://codifycli.com/resources/ssh-key) and [github-cli-ssh-key](https://codifycli.com/resources/github-cli-ssh-key) set one up, and Codify runs them before chezmoi when they're in the same config.
- A source folder that exists but isn't a clone (from `chezmoi init` with no repository) isn't replaced. Push it, or move it away, first.
