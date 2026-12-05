# asdf-install

[asdf](https://asdf-vm.com) installs and switches between versions of languages and tools like Node.js, Python and Go. Projects that use it commit a `.tool-versions` file listing the versions they need.

This resource installs those versions: either everything a project's `.tool-versions` file lists, or a list of versions of one tool. It needs [asdf](https://codifycli.com/resources/asdf) installed. Part of the [asdf group](https://codifycli.com/resources/groups/asdf).

## Installing a `.tool-versions` file

Point `directory` at a folder with a `.tool-versions` file. Codify adds any plugin the file needs that isn't installed yet and runs `asdf install` in that folder:

```json
[
  { "type": "asdf" },
  { "type": "asdf-install", "directory": "~/projects/my-app" }
]
```

The resource counts as applied when `asdf current` in that folder reports every version in the file. Use this to set up a cloned project in one step, typically right after a [git-repository](https://codifycli.com/resources/git-repository).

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
- [asdf-plugin](https://codifycli.com/resources/asdf-plugin) can also install versions through its `versions` parameter. Use `asdf-install` when you want the versions to come from a project.
