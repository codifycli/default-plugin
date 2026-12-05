# uv

[uv](https://docs.astral.sh/uv/) is a fast Python package and project manager from Astral. One tool installs Python versions, creates virtual environments, installs packages and runs command line tools, so it can stand in for pip, pip-tools, pyenv, virtualenv and pipx.

This resource installs uv and manages the Python versions and tools you install with it.

## How it works

On macOS, uv is installed with Homebrew. On Linux, Codify runs Astral's install script and adds `~/.local/bin` to `PATH` in your shell RC file.

- `pythonVersions` are installed with `uv python install`.
- `global` installs that version with `--default`, which puts `python` and `python3` in `~/.local/bin`.
- `tools` are installed with `uv tool install`, each in its own isolated environment, like pipx.

```json
[
  {
    "type": "uv",
    "pythonVersions": ["3.13", "3.12"],
    "global": "3.13",
    "tools": ["ruff", "httpie"]
  }
]
```

Removing a Python version or a tool from its list uninstalls it on the next apply. Python versions and tools you added with uv by hand stay.

## Destroying

`codify destroy uv` asks which Python versions and tools to uninstall, or whether to remove uv itself. Removing uv deletes the `uv` and `uvx` binaries and uv's data directory, and removes the PATH line from your shell RC file.

## Notes

- Projects that use uv (`uv sync`, `uv run`) don't need anything else from Codify. [project-install](https://codifycli.com/resources/project-install) can run `uv sync` in a cloned repository for you.
