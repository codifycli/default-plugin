# git

[Git](https://git-scm.com) is the version control system most code lives in. It records every change to a project, so you can go back to earlier versions, work on branches and share code through GitHub, GitLab and similar hosts. Every commit carries a name and email address.

This resource installs git if it's missing, sets that identity (`user.name` and `user.email`) and can sign your commits with an SSH key. Part of the [Git group](https://codifycli.com/resources/groups/git).

## How it works

On macOS, git comes with the Xcode Command Line Tools, which Codify adds to the plan when they're missing. On Linux, Codify installs git with your package manager. On Windows, it installs Git for Windows with winget (`Git.Git`), which asks for administrator rights, and adds `git` to the Path for every user. `username` and `email` are then set with `git config --global`:

```json
[
  {
    "type": "git",
    "username": "Ada Lovelace",
    "email": "ada@example.com"
  }
]
```

Changing either value updates your global git config.

## Signing commits

Anyone can put any name and email on a commit. Signing proves the commit came from you: GitHub marks signed commits as **Verified** when it knows the key.

Set `signingKey` to an SSH public key and Codify sets `gpg.format` to `ssh`, points `user.signingkey` at the key and turns on `commit.gpgsign` and `tag.gpgsign`, so every commit and tag is signed without extra flags. GitHub only shows the badge once the same key is on your account as a signing key, which [github-cli-ssh-key](https://codifycli.com/resources/github-cli-ssh-key) does with `keyType` set to `signing`:

```json
[
  { "type": "ssh-key", "passphrase": "" },
  {
    "type": "git",
    "username": "Ada Lovelace",
    "email": "ada@example.com",
    "signingKey": "~/.ssh/id_ed25519.pub"
  },
  { "type": "github-cli" },
  { "type": "github-cli-auth", "scopes": ["admin:ssh_signing_key"] },
  {
    "type": "github-cli-ssh-key",
    "title": "work-laptop (signing)",
    "keyFile": "~/.ssh/id_ed25519.pub",
    "keyType": "signing"
  }
]
```

SSH signing needs git 2.34 or newer. The key's email doesn't matter to GitHub, but the commit's email has to be one on your account.

## Destroying

Removing `signingKey` from the config unsets the four signing settings. Destroying the resource unsets everything it set and uninstalls git on Linux and Windows. On macOS, git belongs to the Command Line Tools and stays installed.

## Notes

- On Windows, the global config is `%USERPROFILE%\.gitconfig`. A git you run inside WSL has its own, so with WSL add `"target": "windows"` for the Windows git, and declare git a second time without it for the one in WSL.
- Use the email address your git host knows you by (on GitHub, a verified email or your `noreply` address), so commits are linked to your account.
- `git log --show-signature` reports signatures as unverified on your own machine unless you also set `gpg.ssh.allowedSignersFile`. GitHub doesn't need it.
- To configure anything beyond the name, email and signing, keep a `.gitconfig` in a dotfiles repository and link it with [symlink](https://codifycli.com/resources/symlink).
