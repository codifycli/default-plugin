# mise-tool

[mise](https://mise.jdx.dev) is a version manager for programming languages and developer tools: Node.js, Python, Go, Terraform, and packages from npm, cargo or GitHub releases. You tell it which version of a tool you want, and it installs that version and puts it on your `PATH`.

This resource installs one tool with mise and sets the versions you use by default, plus the tool's options when it has some. Part of the [mise group](https://codifycli.com/resources/groups/mise).

## How it works

Codify runs `mise use --global` with every version you list, which installs them and writes the tool to `~/.config/mise/config.toml`. The first version is the one on your `PATH`; the others stay installed for `mise exec` or for projects that ask for them.

```json
[
  { "type": "mise" },
  { "type": "mise-tool", "tool": "python", "versions": ["3.13", "3.12"] },
  { "type": "mise-tool", "tool": "github:BurntSushi/ripgrep", "versions": ["latest"], "options": { "bin": "rg" } }
]
```

`tool` is a name from the [mise registry](https://mise.jdx.dev/registry.html) (`node`, `python`, `terraform`) or a backend identifier for anything outside it (`npm:prettier`, `cargo:ripgrep`, `github:owner/repo`). Leave the version out of it; versions go in `versions`.

Versions work like they do in mise. A prefix such as `22` means the newest 22.x release, and the config keeps `22`, not the release it picked. `latest` and `lts` are kept current: on each plan Codify asks `mise outdated` whether a newer release is out and installs it if so.

`options` are written next to the version, so the config ends up as `"github:BurntSushi/ripgrep" = { version = "latest", bin = "rg" }`. Which options exist depends on the backend and the tool; the [backend docs](https://mise.jdx.dev/dev-tools/backends/) list them. Changing them rewrites the tool's entry with the new options.

Removing a version from `versions` runs `mise unuse --global tool@version`, which deletes the install unless a project still uses it.

## Destroying

`codify destroy mise-tool` asks which versions to remove, or whether to remove the tool. Removing the tool takes it out of the global config and deletes the installs nothing else uses. mise itself stays.

## Notes

- Codify adds a [mise](https://codifycli.com/resources/mise) resource to the plan if your config doesn't have one.
- The `tools` list of the `mise` resource writes to the same config. Keep each tool in one of the two places, or they will keep replacing each other's versions.
- Versions only allow letters, digits and `. _ : / + -`, and option values can't hold spaces, commas, `=` or brackets, since they are passed to `mise use` as `tool[key=value]@version`.
