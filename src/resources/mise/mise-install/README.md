# mise-install

[mise](https://mise.jdx.dev) is a version manager for developer tools and programming languages. Projects can pin the versions they need with a `.tool-versions` or `mise.toml` file and mise will switch to them when you `cd` into the project. The versions still need to be installed once on a new machine.

Installs tools pinned by a project as `mise install` would inside the project. Trusts the project's mise config. Part of the [mise group](https://codifycli.com/resources/groups/mise).

## How it works

Codify runs `mise trust` and then `mise install` in `directory`, reading all config files mise reads in that directory: `mise.toml`, `.mise.toml`, `mise.local.toml`, `.tool-versions`, `.config/mise.toml` and `.mise/config.toml`.

A plan checks if a tool from the project's own config files is listed in `mise ls --missing` and if the project is trusted according to `mise trust --show`. If both are fine, nothing is run. When a commit that bumps a version is pulled, the next apply installs it.

A typical use is right after cloning:

```json
[
  { "type": "mise" },
  { "type": "git-repository", "repository": "git@github.com:org/web-app.git", "directory": "~/projects/web-app" },
  { "type": "mise-install", "directory": "~/projects/web-app" },
  { "type": "project-install", "directory": "~/projects/web-app" }
]
```

[project-install](https://codifycli.com/resources/project-install) runs after `mise-install`, so that `npm install` or `uv sync` uses the Node.js or Python version requested by the project.

## Trust

In addition to pinning versions, a mise config can define tasks and hooks, source scripts, and set environment variables. mise only loads those parts for configs you trusted, and `mise install` trusts the project it runs in. Codify also runs `mise trust` first, for older versions of mise. Only point `mise-install` at projects whose config you'd run yourself.

## Destroying

`mise-install` doesn't do anything when destroyed. Tool versions can be shared with other projects and your global config. Use `mise prune` to delete unused versions.

## Notes

- Codify adds a [mise](https://codifycli.com/resources/mise) resource to the plan if your config doesn't have one.
- The apply fails if the directory has no mise config file.
- Some tools build from source (Ruby, and Python on some systems), so the first install can take a few minutes.
