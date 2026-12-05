# venv-project

A Python virtual environment is a folder with its own Python and its own installed packages, so each project can use different package versions without conflicts. Python ships with the `venv` module to create them (`python -m venv`).

This resource creates a virtual environment for a project and can install the project's `requirements.txt` into it.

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
- The environment uses whichever `python` is first on your PATH. Put [pyenv](https://codifycli.com/resources/pyenv) or [uv](https://codifycli.com/resources/uv) in the same config to pick the version.
- [virtualenv-project](https://codifycli.com/resources/virtualenv-project) does the same with the third-party virtualenv tool.
