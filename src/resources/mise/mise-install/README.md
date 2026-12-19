# mise-install

[mise](https://mise.jdx.dev) is a version manager for programming languages and developer tools. A project can pin the versions it needs in a `mise.toml` or `.tool-versions` file, and mise switches to them when you `cd` into the project. On a new machine, those versions still have to be installed once.

This resource installs every tool a project pins, the way `mise install` does inside the project, and trusts the project's mise config. Part of the [mise group](https://codifycli.com/resources/groups/mise).

## How it works

Codify runs `mise trust` and then `mise install` in `directory`. It reads every config file mise does there: `mise.toml`, `.mise.toml`, `mise.local.toml`, `.tool-versions`, `.config/mise.toml` and `.mise/config.toml`.

A plan checks two things: whether `mise ls --missing` lists a tool from the project's own config files, and whether `mise trust --show` says the project is trusted. Once both are fine, nothing runs. Pulling a commit that bumps a version makes the next apply install it.

A typical use is right after cloning:

```json
[
  { "type": "mise" },
  { "type": "git-repository", "repository": "git@github.com:org/web-app.git", "directory": "~/projects/web-app" },
  { "type": "mise-install", "directory": "~/projects/web-app" },
  { "type": "project-install", "directory": "~/projects/web-app" }
]
```

[project-install](https://codifycli.com/resources/project-install) runs after `mise-install`, so `npm install` or `uv sync` uses the Node.js or Python version the project asked for.

## Trust

A mise config can do more than pin versions: it can set environment variables, source scripts and define hooks and tasks. mise only loads those parts for configs you trusted, and `mise install` trusts the project it runs in. Codify runs `mise trust` first as well, for older versions of mise. Only point `mise-install` at projects whose config you'd run yourself.

## Destroying

Destroying `mise-install` does nothing. The tool versions can be shared with your global config and with other projects. Run `mise prune` to delete versions that nothing uses anymore.

## Notes

- Codify adds a [mise](https://codifycli.com/resources/mise) resource to the plan if your config doesn't have one.
- The apply fails if the directory has no mise config file.
- Some tools build from source (Ruby, and Python on some systems), so the first install can take a few minutes.
