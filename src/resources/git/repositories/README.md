# git-repositories

This resource clones several git repositories into the same parent folder. Each one gets a subfolder named after the repository, the same as running `git clone` in that folder. To clone one repository to an exact path, use [git-repository](https://codifycli.com/resources/git-repository). Part of the [Git group](https://codifycli.com/resources/groups/git).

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

Codify never deletes cloned repositories, because they may hold work that isn't pushed. `codify uninstall` and `codify destroy` leave them where they are and say so, and the rest of the uninstall goes ahead. Removing a URL from the list fails with a message asking you to delete that folder yourself.

## Notes

- See [git-repository](https://codifycli.com/resources/git-repository) for SSH setup, or to clone into a folder with a different name.
