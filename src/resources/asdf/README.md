# asdf

[asdf](https://asdf-vm.com) is a version manager for programming languages and developer tools. One command line installs and switches between versions of Node.js, Python, Ruby, Go, Terraform and hundreds of other tools, each through a plugin. Instead of running nvm, pyenv and rbenv side by side, you use one tool, and each project pins its versions in a `.tool-versions` file.

This resource installs asdf and adds the plugins you list. Part of the [asdf group](https://codifycli.com/resources/groups/asdf).

## How it works

On macOS, asdf is installed with Homebrew. On Linux, Codify downloads the latest release binary from GitHub into `~/.local/bin`. On both, it adds the asdf shims directory to `PATH` in your shell RC file so the tools asdf installs are found.

`plugins` adds asdf plugins by name. Removing a plugin from the list removes it on the next apply. Plugin names come from the [asdf plugin index](https://github.com/asdf-vm/asdf-plugins).

Getting a tool through asdf takes three steps: install asdf, add the plugin for the tool, then install a version of it. Codify splits these across three resources:

- `asdf` installs asdf and, optionally, plugins.
- [asdf-plugin](https://codifycli.com/resources/asdf-plugin) adds one plugin and installs versions of its tool.
- [asdf-install](https://codifycli.com/resources/asdf-install) installs the versions in a project's `.tool-versions` file, or a list of versions of one tool.

A typical setup uses `asdf` with `asdf-plugin`:

```json
[
  { "type": "asdf" },
  { "type": "asdf-plugin", "plugin": "nodejs", "versions": ["latest"] },
  { "type": "asdf-plugin", "plugin": "python", "versions": ["3.12.4"] }
]
```

## Destroying

`codify destroy asdf` asks which plugins to remove, or whether to remove asdf itself. Removing asdf uninstalls it, deletes `~/.asdf` (every installed tool version goes with it) and removes the shims line from your shell RC file.

## Notes

- On macOS, asdf is installed with Homebrew. Codify adds a `homebrew` resource to the plan if your config doesn't have one.
- Installing a version doesn't select it. Run `asdf set <tool> <version>` in a project, or `asdf set -u <tool> <version>` for your user, or commit a `.tool-versions` file and use [asdf-install](https://codifycli.com/resources/asdf-install).
