# git-repository

Cloning downloads a copy of a git repository, with its full history, so you can work on it. This resource clones a repository from GitHub, GitLab, Bitbucket or any other remote `git clone` accepts, so a new machine has your projects in place. Part of the [Git group](https://codifycli.com/resources/groups/git).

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

Codify never deletes a cloned repository, because it may hold work that isn't pushed. `codify uninstall` and `codify destroy` leave it where it is and say so, and the rest of the uninstall goes ahead. Delete the folder yourself when you no longer need it.

## Notes

- Cloning over SSH needs a key that the host knows. The usual GitHub setup is [ssh-key](https://codifycli.com/resources/ssh-key), [ssh-add](https://codifycli.com/resources/ssh-add), [ssh-config](https://codifycli.com/resources/ssh-config) and [wait-github-ssh-key](https://codifycli.com/resources/wait-github-ssh-key), which Codify applies before the clone, or [github-cli-auth](https://codifycli.com/resources/github-cli-auth) with the GitHub CLI.
- To clone several repositories into the same folder, use [git-repositories](https://codifycli.com/resources/git-repositories).
