# onepassword-cli

[1Password](https://1password.com) is a password manager. In addition to website logins, developers use it to store API keys, database passwords and SSH keys. The 1Password CLI (`op`) lets you fetch secrets from your vault in the terminal, avoiding the need to keep them in plain text in `.env` files or shell history. For example, `op read "op://Dev/Stripe/secret key"` prints a secret, and `op run --env-file=.env -- npm start` runs a program with secret references in its `.env` replaced with the real values.

This resource installs `op` and adds tab completion to your shell.

## How it works

The macOS `op` binary is installed via the `1password-cli` Homebrew cask, which installs 1Password's signed installer package and places `op` in `/usr/local/bin`. On Linux, Codify adds 1Password's package repository and installs the `1password-cli` package:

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

If you have already set up 1Password's repository (for example, you installed the desktop app from it), Codify will use it as is.

`shellCompletion` (on by default) adds this line to `.zshrc` or `.bashrc`:

```bash
command -v op >/dev/null 2>&1 && { (( $+functions[compdef] )) || { autoload -Uz compinit && compinit; }; eval "$(op completion zsh)"; compdef _op op; }
```

```json
[
  { "type": "onepassword-cli", "shellCompletion": true }
]
```

The install doesn't sign you in. The easiest way is to enable **Settings › Developer › Integrate with 1Password CLI** in the 1Password app. Then `op` uses the app (and Touch ID or your system password) rather than your account password. If you don't use the app, `op account add` uses your email, Secret Key and password.

## Destroying

`codify destroy onepassword-cli` uninstalls `op` from the package or cask it was installed from and removes the completion line. On Linux, Codify deletes the key and repository files it wrote, but does not delete any written by 1Password's own guide. It leaves `~/.config/op` (the list of accounts `op` knows about) alone. If you installed `op` some other way (a zip download), it leaves that alone.

## Notes

- Arch Linux only has the CLI in the AUR. Add `1password-cli` to the [aur](https://codifycli.com/resources/aur) resource instead.
- [direnv](https://codifycli.com/resources/direnv) pairs well with `op`: a project's `.envrc` can run `export STRIPE_KEY=$(op read "op://Dev/Stripe/secret key")` whenever you enter its folder.
