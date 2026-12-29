# mise-tool

[mise](https://mise.jdx.dev) is a version manager for developer tools and programming languages like Node.js, Python, Go, Terraform, and packages from npm, cargo or GitHub releases. You specify the version of a tool you want, and mise installs it and puts it on your `PATH`.

This resource installs a tool using mise, and sets your default versions and options for the tool if it has any. Part of the [mise group](https://codifycli.com/resources/groups/mise).

## How it works

For each version you list, Codify runs `mise use --global`, which installs the version and adds the tool to `~/.config/mise/config.toml`. The first version is placed on your `PATH`. Additional versions remain installed for use with `mise exec` or by projects that require them.

```json
[
  { "type": "mise" },
  { "type": "mise-tool", "tool": "python", "versions": ["3.13", "3.12"] },
  { "type": "mise-tool", "tool": "github:BurntSushi/ripgrep", "versions": ["latest"], "options": { "bin": "rg" } }
]
```

The name of `tool` is the [mise registry](https://mise.jdx.dev/registry.html) name (`node`, `python`, `terraform`) or a backend identifier (`npm:prettier`, `cargo:ripgrep`, `github:owner/repo`) for tools not in the registry. Do not include a version in `tool`. The version goes in `versions`.

Version selection works the same as mise. A prefix like `22` selects the newest 22.x release, and the config retains `22` rather than the chosen release. `latest` and `lts` remain current because on each plan Codify runs `mise outdated` to check if a newer release exists, and installs it if so.

`options` are written next to the version, so the config will look like `"github:BurntSushi/ripgrep" = { version = "latest", bin = "rg" }`. The available options depend on the backend and tool and are listed in the [backend docs](https://mise.jdx.dev/dev-tools/backends/). If you set options, the tool's entry will be rewritten with the new options.

Removing a version from `versions` executes `mise unuse --global tool@version`, which removes the install if no project is still using it.

## Destroying

When running `codify destroy mise-tool`, you are prompted to choose which versions to remove, or to remove the tool itself. Removing the tool removes it from the global config and deletes the installs that are not used by anything else. It does not remove mise itself.

## Notes

- Codify adds a [mise](https://codifycli.com/resources/mise) resource to the plan if your config doesn't have one.
- The `tools` list of the `mise` resource writes to the same config. Keep each tool in one of the two places, or they will keep replacing each other's versions.
- Versions only allow letters, digits and `. _ : / + -`, and option values can't hold spaces, commas, `=` or brackets, since they are passed to `mise use` as `tool[key=value]@version`.
