# vscode-extensions

[VS Code](https://code.visualstudio.com) gets most of its features from extensions: language support, linters, themes and so on.

This resource installs a list of extensions into an existing [VS Code](https://codifycli.com/resources/vscode) install. You can declare it several times, for example one list per language or project, as long as each one has a `name`. Part of the [Visual Studio Code group](https://codifycli.com/resources/groups/vscode).

## How it works

Each extension is installed by ID with `code --install-extension`. Only the extensions in this resource's list are managed: removing one uninstalls it on the next apply, and extensions you installed from the marketplace stay.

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

Destroying the resource uninstalls the extensions in its list. VS Code stays installed, along with every extension the list doesn't name.

## Notes

- VS Code must be installed. Add a [vscode](https://codifycli.com/resources/vscode) resource, or install it some other way first.
