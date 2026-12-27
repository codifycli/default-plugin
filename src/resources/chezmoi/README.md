# chezmoi

Dotfiles are the settings files in your home folder that start with a dot, like `.zshrc` for your shell, `.gitconfig` for Git, and `.config/nvim` for Neovim. Over a few years, they accumulate a lot of small choices, and setting up a new computer means copying them over by hand. [chezmoi](https://www.chezmoi.io) stores them in a Git repository (usually called `dotfiles` on GitHub) and writes them into place on any computer with one command. It can use templates to change files per machine, and it can get secrets from a password manager instead of the repository.

This resource installs chezmoi and, if you give it your repository, clones it and applies your dotfiles.

## How it works

Codify installs chezmoi via Homebrew on macOS, and via pacman on Arch based systems. On other Linux systems Codify downloads the newest release from GitHub into `/usr/local/bin`.

If `repository` is set, Codify runs `chezmoi init`. This clones the repository into chezmoi's source folder (`~/.local/share/chezmoi`) and, unless `apply` is `false`, writes your dotfiles to your home folder:

```bash
chezmoi init --apply octocat
```

`octocat` is shorthand for `https://github.com/octocat/dotfiles.git`. You can also use `octocat/my-dotfiles`, `gitlab.com/octocat/dotfiles`, or full URLs. Codify treats different ways of writing the same repository as equal. Use `ssh` to clone a private repository over SSH, and `branch` to use a branch other than the default.

Some dotfiles ask you a question or two the first time, like your email for `.gitconfig`. Answer them in the terminal, or in advance with `promptValues` (passed as `--promptString email=...`):

```json
{
  "type": "chezmoi",
  "repository": "octocat",
  "promptValues": { "email": "${{ secrets.user.EMAIL }}" }
}
```

If a dotfile already exists and differs from the version in the repository, chezmoi asks whether it should overwrite the file.

Codify only sets up the initial clone. For day-to-day use you work with chezmoi itself, for example `chezmoi update` to pull and apply the latest changes from the repository, `chezmoi add ~/.zshrc` to start tracking a file, and `chezmoi cd` to open the source folder, where you can commit and push changes.

If you change `repository`, Codify runs `chezmoi purge` and clones the new repository. Codify refuses if the source folder has changes that are not committed and pushed.

## Destroying

`codify destroy chezmoi` runs `chezmoi purge`, which removes the source folder, chezmoi's config and its state. It then uninstalls chezmoi if Homebrew, pacman or Codify's download installed it. The dotfiles written to your home folder stay, and so does your repository. If the source folder has unpushed changes, it is kept and a message is displayed.

## Notes

- A private repository over SSH needs an SSH key that your Git host knows. [ssh-key](https://codifycli.com/resources/ssh-key) and [github-cli-ssh-key](https://codifycli.com/resources/github-cli-ssh-key) set one up, and Codify runs them before chezmoi when they're in the same config.
- A source folder that exists but isn't a clone (from `chezmoi init` with no repository) isn't replaced. Push it, or move it away, first.
