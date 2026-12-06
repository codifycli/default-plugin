# project-installs

This resource installs the dependencies of several projects that share the same options. It works like [project-install](https://codifycli.com/resources/project-install), with `directories` instead of `directory`. Part of the [Project dependencies group](https://codifycli.com/resources/groups/project-install).

## How it works

Each directory is checked on its own: Codify picks its package managers from its files and only installs the projects whose manifests or lockfiles changed since the last install.

```json
[
  {
    "type": "git-repositories",
    "parentDirectory": "~/projects",
    "repositories": [
      "git@github.com:my-org/api.git",
      "git@github.com:my-org/web.git"
    ]
  },
  {
    "type": "project-installs",
    "directories": ["~/projects/api", "~/projects/web"],
    "frozenLockfile": true
  }
]
```

`packageManagers`, `frozenLockfile`, `args`, `env` and `virtualEnv` apply to every directory. See [project-install](https://codifycli.com/resources/project-install) for what each does.

Destroying the resource does nothing.
