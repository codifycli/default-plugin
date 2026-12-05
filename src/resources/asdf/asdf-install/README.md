# asdf-install

Installs tool versions with [asdf](../README.md), either from a project's `.tool-versions` file or from a list of versions of one tool.

## Installing a `.tool-versions` file

Point `directory` at a folder with a `.tool-versions` file. Codify adds any plugin the file needs that isn't installed yet and runs `asdf install` in that folder:

```json
[
  { "type": "asdf" },
  { "type": "asdf-install", "directory": "~/projects/my-app" }
]
```

The resource counts as applied when `asdf current` in that folder reports every version in the file. Use this to set up a cloned project in one step, typically right after a [git-repository](../../git/repository/README.md).

## Installing versions of one tool

Set `plugin` and `versions` instead of `directory`:

```json
[
  { "type": "asdf" },
  { "type": "asdf-plugin", "plugin": "nodejs" },
  { "type": "asdf-install", "plugin": "nodejs", "versions": ["20.15.0", "latest"] }
]
```

`directory` can't be combined with `plugin` and `versions`, and `plugin` and `versions` must be set together.

## Destroying

Destroying uninstalls the versions the resource installed: the listed versions, or the versions in the `.tool-versions` file.

## Notes

- Versions must match one of the names `asdf list all <plugin>` prints.
- [asdf-plugin](../asdf-plugin/README.md) can also install versions through its `versions` parameter. Use `asdf-install` when you want the versions to come from a project.
