# asdf-plugin

[asdf](https://asdf-vm.com) manages versions of languages and tools, but it doesn't know any tool on its own. Each tool (nodejs, python, golang and hundreds more) comes from a plugin, which tells asdf where to download versions and how to install them.

This resource adds one plugin and installs the versions of its tool you list. Use one `asdf-plugin` per tool. It needs [asdf](https://codifycli.com/resources/asdf) installed. Part of the [asdf group](https://codifycli.com/resources/groups/asdf).

## How it works

Codify runs `asdf plugin add <plugin>`, then `asdf install <plugin> <version>` for each entry in `versions`. Removing a version from the list uninstalls it on the next apply. Versions you installed with `asdf install` by hand stay.

Versions must match one of the names `asdf list all <plugin>` prints; asdf doesn't match partial versions. The `latest` keyword tracks the newest release: each apply installs it when a newer one is out, and older installs are kept.

Plugins outside the [asdf plugin index](https://github.com/asdf-vm/asdf-plugins) can be added from a git repository with `gitUrl`:

```json
[
  { "type": "asdf" },
  {
    "type": "asdf-plugin",
    "plugin": "golang",
    "gitUrl": "https://github.com/asdf-community/asdf-golang.git",
    "versions": ["latest"]
  }
]
```

`codify import asdf-plugin` imports every plugin that is added, with its installed versions.

## Destroying

`codify destroy asdf-plugin` asks which versions to uninstall, or whether to remove the plugin itself. Removing the plugin also removes every version of its tool.

## Notes

- Installing a version doesn't select it. Run `asdf set <tool> <version>` in a project, or `asdf set -u <tool> <version>` for your user.
- Many plugins compile the tool from source, so on macOS Codify adds the Xcode Command Line Tools to the plan when they're missing. Some plugins need more build dependencies; check the plugin's README.
