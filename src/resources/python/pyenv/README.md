# pyenv

[pyenv](https://github.com/pyenv/pyenv) is a version manager for Python. It installs several Python versions side by side and switches between them per project or for your user, without touching the Python that comes with your system.

This resource installs pyenv, installs the Python versions you list and sets the global one.

## How it works

pyenv builds Python from source, so Codify first installs the build dependencies: openssl, readline, sqlite, xz, tcl-tk and zlib with Homebrew on macOS, or the matching `-dev` packages on Linux. It then runs the pyenv installer and adds `PYENV_ROOT`, the PATH entry and `pyenv init` to your shell startup file.

Each entry in `pythonVersions` is installed with `pyenv install`, and `global` is set with `pyenv global`. Versions can be partial: `3.12` matches an installed 3.12.x, or installs the newest 3.12 release when none is. The `latest` keyword tracks the newest stable release, and each apply installs it when a newer one is out (older installs are kept):

```json
[
  {
    "type": "pyenv",
    "pythonVersions": ["latest", "3.11"],
    "global": "latest"
  }
]
```

Python has no LTS releases, so `lts` isn't supported. Removing a version from `pythonVersions` uninstalls it on the next apply. A version you installed with `pyenv install` by hand stays.

## Destroying

`codify destroy pyenv` asks which Python versions to uninstall, or whether to remove pyenv itself. Removing pyenv deletes `$(pyenv root)` (every version goes with it) and removes the pyenv lines from your shell startup file.

## Notes

- Building a Python version takes a few minutes. Run `codify apply --verbose` to follow the build output.
- Open a new terminal after the first apply so your shell loads pyenv.
