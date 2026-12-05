# git-repository

Clones a git repository from GitHub, GitLab, Bitbucket or any other remote that `git clone` accepts.

## How it works

Set `repository` to the clone URL (SSH or HTTPS), then choose where it goes:

- `directory` is the exact folder to clone into, like `git clone <url> <directory>`.
- `parentDirectory` is the folder to clone into, with the repository's name as the subfolder, like running `git clone <url>` from that folder.

```json
[
  {
    "type": "git-repository",
    "repository": "git@github.com:my-org/api.git",
    "parentDirectory": "~/projects"
  },
  {
    "type": "git-repository",
    "repository": "https://github.com/my-org/website.git",
    "directory": "~/projects/site"
  }
]
```

The resource counts as applied when the folder exists and is a clone of that repository. Codify doesn't pull, fetch or switch branches afterwards.

For SSH URLs, Codify adds the host's key to `~/.ssh/known_hosts` before the first clone so git doesn't stop to ask whether to trust it. Set `autoVerifySSH` to `false` to skip this.

## Destroying

Codify never deletes a cloned repository, because it may hold work that isn't pushed. Destroying fails with a message asking you to delete the folder yourself.

## Notes

- Cloning over SSH needs a key that the host knows. The usual GitHub setup is [ssh-key](../../ssh/README.md), [ssh-add](../../ssh/ssh-add/README.md), [ssh-config](../../ssh/ssh-config/README.md) and [wait-github-ssh-key](../wait-github-ssh-key/README.md), which Codify applies before the clone, or [github-cli-auth](../../github-cli/github-cli-auth/README.md) with the GitHub CLI.
- To clone several repositories into the same folder, use [git-repositories](../repositories/README.md).
