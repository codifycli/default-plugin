# vscode-extensions

Installs a list of extensions into an existing [VS Code](../README.md) install. Declare it several times, for example one list per language or project, and give each one a `name`.

## How it works

Each extension is installed by ID with `code --install-extension`. Only the extensions in this resource's list are managed: removing one uninstalls it on the next apply, and extensions installed some other way are left alone.

```json
[
  { "type": "vscode" },
  {
    "type": "vscode-extensions",
    "name": "python",
    "extensions": ["ms-python.python", "charliermarsh.ruff"]
  },
  {
    "type": "vscode-extensions",
    "name": "go",
    "extensions": ["golang.go"]
  }
]
```

On macOS, set `directory` if VS Code isn't installed in `/Applications`.

Destroying the resource uninstalls the extensions in its list.

## Notes

- VS Code must be installed. Add a [vscode](../README.md) resource, or install it some other way first.
