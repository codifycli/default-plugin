# venv-project

Creates a Python virtual environment for a project with the `venv` module that ships with Python (`python -m venv`). It can also install the project's `requirements.txt` into the new environment.

## How it works

Codify runs `python -m venv <envDir>` from `cwd`, passing the options you set. With `automaticallyInstallRequirementsTxt`, it then activates the environment and installs `requirements.txt` from `cwd`:

```json
[
  {
    "type": "git-repository",
    "repository": "git@github.com:my-org/my-app.git",
    "directory": "~/projects/my-app"
  },
  {
    "type": "venv-project",
    "cwd": "~/projects/my-app",
    "envDir": ".venv",
    "automaticallyInstallRequirementsTxt": true
  }
]
```

The resource counts as applied when the environment directory exists. Options such as `prompt` or `systemSitePackages` only take effect when the environment is created.

## Destroying

Destroying deletes the environment directory.

## Notes

- Codify doesn't activate the environment for your shell. Run `source .venv/bin/activate`, or use a tool such as direnv.
- The environment uses whichever `python` is first on your PATH. Put [pyenv](../pyenv/README.md) or [uv](../uv/README.md) in the same config to pick the version.
- [virtualenv-project](../virtualenv/virtualenv-project/README.md) does the same with the third-party virtualenv tool.
