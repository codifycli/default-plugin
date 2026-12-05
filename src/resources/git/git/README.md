# git

[Git](https://git-scm.com) is the version control system most code lives in. It records every change to a project, so you can go back to earlier versions, work on branches and share code through GitHub, GitLab and similar hosts. Every commit is signed with a name and email address.

This resource installs git if it's missing and sets that identity (`user.name` and `user.email`). Part of the [Git group](https://codifycli.com/resources/groups/git).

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
- To configure anything beyond the name and email, keep a `.gitconfig` in a dotfiles repository and link it with [symlink](https://codifycli.com/resources/symlink).
