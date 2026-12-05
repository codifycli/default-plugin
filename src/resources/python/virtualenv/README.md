# virtualenv

Installs [virtualenv](https://virtualenv.pypa.io), the tool for creating isolated Python environments. It's faster than the built-in `venv` module and can create environments for any installed Python version.

## How it works

Codify installs virtualenv with your system package manager: Homebrew on macOS, apt, dnf or yum on Linux. Destroying uninstalls it the same way.

To create environments with it, add a [virtualenv-project](virtualenv-project/README.md):

```json
[
  { "type": "virtualenv" },
  {
    "type": "virtualenv-project",
    "cwd": "~/projects/my-app",
    "dest": ".venv",
    "automaticallyInstallRequirementsTxt": true
  }
]
```

## Notes

- If you only need plain environments, [venv-project](../venv/README.md) uses the `venv` module that ships with Python and doesn't need this resource.
