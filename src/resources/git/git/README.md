# git

Installs git if it's missing and sets your global commit identity (`user.name` and `user.email`).

## How it works

On macOS, git comes with the Xcode Command Line Tools, which Codify adds to the plan when they're missing. On Linux, Codify installs git with your package manager. `username` and `email` are then set with `git config --global`:

```json
[
  {
    "type": "git",
    "username": "Ada Lovelace",
    "email": "ada@example.com"
  }
]
```

Changing either value updates your global git config. Destroying the resource unsets both values and uninstalls git on Linux. On macOS, git belongs to the Command Line Tools and stays installed.

## Notes

- Use the email address your git host knows you by (on GitHub, a verified email or your `noreply` address), so commits are linked to your account.
- To configure anything beyond the name and email, keep a `.gitconfig` in a dotfiles repository and link it with [symlink](../../shell/symlink/README.md).
