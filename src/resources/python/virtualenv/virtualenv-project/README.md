# virtualenv-project

Creates a Python virtual environment for a project with [virtualenv](../README.md). It can also install the project's `requirements.txt` into the new environment.

## How it works

Codify runs `virtualenv <dest>` from `cwd`, passing the options you set. `python` picks the interpreter, for example a path to a pyenv-installed Python; without it, virtualenv uses the global `python3`. With `automaticallyInstallRequirementsTxt`, Codify then installs `requirements.txt` from `cwd`:

```json
[
  { "type": "virtualenv" },
  {
    "type": "virtualenv-project",
    "cwd": "~/projects/my-app",
    "dest": ".venv",
    "python": "~/.pyenv/versions/3.12.4/bin/python",
    "automaticallyInstallRequirementsTxt": true
  }
]
```

The resource counts as applied when the environment directory exists. Options only take effect when the environment is created.

## Destroying

Destroying deletes the environment directory.

## Notes

- Codify doesn't activate the environment for your shell. Run `source .venv/bin/activate`.
- virtualenv itself must be installed. Add a [virtualenv](../README.md) resource to the same config; Codify applies it first.
