# git-repositories

Clones several git repositories into the same parent folder. Each one gets a subfolder named after the repository.

## How it works

```json
[
  {
    "type": "git-repositories",
    "parentDirectory": "~/projects",
    "repositories": [
      "git@github.com:my-org/api.git",
      "git@github.com:my-org/web.git",
      "git@github.com:my-org/infra.git"
    ]
  }
]
```

Codify clones the repositories that are missing. Adding a URL to the list clones it on the next apply. Repositories that are already there are left as they are: Codify doesn't pull or switch branches.

For SSH URLs, Codify adds the host's key to `~/.ssh/known_hosts` before the first clone. Set `autoVerifySSH` to `false` to skip this.

`codify import git-repositories` finds the clones in a parent folder and lists their remotes.

## Destroying

Codify never deletes cloned repositories. Removing a URL from the list, or destroying the resource, fails with a message asking you to delete the folders yourself.

## Notes

- See [git-repository](../repository/README.md) for SSH setup, or to clone into a folder with a different name.
