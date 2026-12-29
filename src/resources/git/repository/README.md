# git-repository

`git clone` downloads a copy of a git repository, including its full history, so you can work on it. This resource clones a repository from GitHub, GitLab, Bitbucket or any other remote `git clone` accepts so your projects are in place on a new machine. Part of the [Git group](https://codifycli.com/resources/groups/git).

## How it works

Set `repository` to the clone URL (SSH or HTTPS) and choose where it goes:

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

The folder existing and being a clone of that repository counts as applied. Codify does not pull, fetch or switch branches afterwards.

When cloning from SSH URLs, Codify adds the host's key to `~/.ssh/known_hosts` before the first clone so git doesn't ask if you trust the host. You can skip this by setting `autoVerifySSH` to `false`.

## Destroying

Codify never deletes a cloned repository, because it may contain work that hasn't been pushed. `codify uninstall` and `codify destroy` leave the cloned repository where it is, and tell you so. The rest of the uninstall proceeds normally. You can delete the cloned repository yourself whenever you no longer need it.

## Notes

- Cloning over SSH needs a key that the host knows. The usual GitHub setup is [ssh-key](https://codifycli.com/resources/ssh-key), [ssh-add](https://codifycli.com/resources/ssh-add), [ssh-config](https://codifycli.com/resources/ssh-config) and [wait-github-ssh-key](https://codifycli.com/resources/wait-github-ssh-key), which Codify applies before the clone, or [github-cli-auth](https://codifycli.com/resources/github-cli-auth) with the GitHub CLI.
- To clone several repositories into the same folder, use [git-repositories](https://codifycli.com/resources/git-repositories).
