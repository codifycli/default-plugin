# uv

Installs [uv](https://docs.astral.sh/uv/), Astral's Python package and project manager, and manages the Python versions and command-line tools you install with it. uv can stand in for pip, pip-tools, pyenv, virtualenv and pipx.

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

Removing a Python version or a tool from its list uninstalls it on the next apply. Versions and tools you installed yourself and never listed are left alone.

## Destroying

`codify destroy uv` asks which Python versions and tools to uninstall, or whether to remove uv itself. Removing uv deletes the `uv` and `uvx` binaries and uv's data directory, and removes the PATH line from your shell RC file.

## Notes

- Projects that use uv (`uv sync`, `uv run`) don't need anything else from Codify. [project-install](../../project-install/README.md) can run `uv sync` in a cloned repository for you.
