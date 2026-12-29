# asdf

[asdf](https://asdf-vm.com) is a version manager for programming languages and developer tools. It installs and switches between versions of Node.js, Python, Ruby, Go, Terraform and hundreds of other tools through one command line. Rather than using nvm, pyenv and rbenv side by side, you use one tool to manage them all, and each project can pin its versions in a `.tool-versions` file.

This resource installs asdf and adds the plugins you list. Part of the [asdf group](https://codifycli.com/resources/groups/asdf).

## How it works

Codify installs asdf via Homebrew on macOS and downloads the latest release binary from GitHub into `~/.local/bin` on Linux. On both it adds the asdf shims directory to `PATH` in your shell RC file so that tools installed via asdf are found.

`plugins` adds asdf plugins by name. Any plugin removed from the list will be removed on the next apply. Plugin names come from the [asdf plugin index](https://github.com/asdf-vm/asdf-plugins).

There are three steps to getting a tool via asdf: installing asdf itself, adding the plugin for the tool, and then installing a version of the tool. Codify splits these into three resources:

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

`codify destroy asdf` will ask you whether you want to remove asdf itself, or one or more plugins. Removing asdf will uninstall asdf, delete `~/.asdf` (which includes every installed tool version) and remove the shims line from your shell RC file.

## Notes

- On macOS, asdf is installed with Homebrew. Codify adds a `homebrew` resource to the plan if your config doesn't have one.
- Installing a version doesn't select it. Run `asdf set <tool> <version>` in a project, or `asdf set -u <tool> <version>` for your user, or commit a `.tool-versions` file and use [asdf-install](https://codifycli.com/resources/asdf-install).
