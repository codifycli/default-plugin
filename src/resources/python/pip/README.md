# pip

Installs Python packages with pip, either into the active Python or into a virtual environment.

## How it works

`install` takes package names, or objects with a `name` and a `version` to pin one. `installFiles` takes requirements files and installs them with `pip install -r`:

```json
[
  {
    "type": "pip",
    "install": ["requests", { "name": "numpy", "version": "2.2.2" }]
  },
  {
    "type": "pip",
    "virtualEnv": "~/projects/my-app/.venv",
    "install": [],
    "installFiles": ["~/projects/my-app/requirements.txt"]
  }
]
```

`virtualEnv` is the path to an existing environment. Codify activates it before running pip, so packages go into that environment. Add one `pip` resource per environment.

Removing a package or requirements file from the list uninstalls its packages on the next apply. Packages you installed yourself and never listed are left alone.

## Destroying

pip is never removed. `codify destroy pip` asks which packages to uninstall instead.

## Notes

- Recent Python builds from Homebrew and Debian refuse `pip install` outside a virtual environment ([PEP 668](https://peps.python.org/pep-0668/)). Use `virtualEnv`, a Python installed by [pyenv](../pyenv/README.md) or [uv](../uv/README.md), or `uv tool` for command-line tools.
- To create the environment in the same config, add a [venv-project](../venv/README.md) or [virtualenv-project](../virtualenv/virtualenv-project/README.md). Codify creates it before installing into it.
