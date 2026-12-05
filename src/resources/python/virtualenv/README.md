# virtualenv

A Python virtual environment is a folder with its own Python and its own installed packages, so each project can use different package versions without conflicts. [virtualenv](https://virtualenv.pypa.io) creates them. It's faster than the built-in `venv` module and works with any installed Python version.

This resource installs virtualenv. To create an environment for a project, add a [virtualenv-project](https://codifycli.com/resources/virtualenv-project). Part of the [virtualenv group](https://codifycli.com/resources/groups/virtualenv).

## How it works

Codify installs virtualenv with your system package manager: Homebrew on macOS, apt, dnf or yum on Linux. Destroying uninstalls it the same way.

To create environments with it, add a [virtualenv-project](https://codifycli.com/resources/virtualenv-project):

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

- If you only need plain environments, [venv-project](https://codifycli.com/resources/venv-project) uses the `venv` module that ships with Python and doesn't need this resource.
