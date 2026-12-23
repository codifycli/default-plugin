# onepassword-cli

[1Password](https://1password.com) is a password manager. Besides website logins, developers keep API keys, database passwords and SSH keys in it. The 1Password CLI (`op`) gets those secrets out of your vault from the terminal, so they don't have to sit in plain text in `.env` files or shell history. `op read "op://Dev/Stripe/secret key"` prints one secret, and `op run --env-file=.env -- npm start` starts a program with secret references in its `.env` replaced by the real values.

This resource installs `op` and adds its tab completion to your shell.

## How it works

On macOS `op` comes from the `1password-cli` Homebrew cask, which runs 1Password's signed installer package and puts `op` in `/usr/local/bin`. On Linux Codify adds 1Password's own package repository and installs the `1password-cli` package from it:

- **Debian and Ubuntu**: 1Password's signing key goes to `/etc/apt/keyrings/1password-cli.asc` and the repository to `/etc/apt/sources.list.d/1password-cli.sources`.

  ```
  Types: deb
  URIs: https://downloads.1password.com/linux/debian/amd64
  Suites: stable
  Components: main
  Architectures: amd64
  Signed-By: /etc/apt/keyrings/1password-cli.asc
  ```

- **Fedora and RHEL**: the key is imported with `rpm --import` and the repository is written to `/etc/yum.repos.d/1password-cli.repo`.

When 1Password's repository is already set up (you installed the desktop app from it, for example), Codify uses it as it is.

With `shellCompletion` (on by default), this line goes into `.zshrc` or `.bashrc`:

```bash
command -v op >/dev/null 2>&1 && { (( $+functions[compdef] )) || { autoload -Uz compinit && compinit; }; eval "$(op completion zsh)"; compdef _op op; }
```

```json
[
  { "type": "onepassword-cli", "shellCompletion": true }
]
```

Signing in isn't part of the install. The easiest way is to turn on **Settings › Developer › Integrate with 1Password CLI** in the 1Password app, so `op` asks the app (and Touch ID or your system password) instead of your account password. Without the app, `op account add` signs in with your email, Secret Key and password.

## Destroying

`codify destroy onepassword-cli` removes the completion line and uninstalls `op` with the cask or package it came from. On Linux the repository and key files Codify wrote are deleted, while ones that 1Password's own guide wrote stay. `~/.config/op`, the list of accounts `op` knows about, is kept. An `op` you installed some other way (a zip download) is left where it is.

## Notes

- Arch Linux only has the CLI in the AUR. Add `1password-cli` to the [aur](https://codifycli.com/resources/aur) resource instead.
- [direnv](https://codifycli.com/resources/direnv) pairs well with `op`: a project's `.envrc` can run `export STRIPE_KEY=$(op read "op://Dev/Stripe/secret key")` whenever you enter its folder.
