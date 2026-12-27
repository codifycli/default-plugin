# poetry

In a Python project, you usually depend on other people's packages from PyPI. [Poetry](https://python-poetry.org) is a tool that helps you keep track of them: you list what you need in `pyproject.toml`, `poetry add requests` adds one, and Poetry writes the exact versions it picked into `poetry.lock` so everyone on the project installs the same thing. It also creates a virtual environment for each project (a private copy of Python and its packages), so `poetry install` and `poetry run pytest` never touch the Python your system uses. When you want to publish a package of your own, `poetry build` and `poetry publish` do that too.

This resource installs Poetry via pipx, adds Poetry plugins and sets global settings. If you need particular Python versions, use [pyenv](https://codifycli.com/resources/pyenv) alongside.

## How it works

```json
[
  {
    "type": "poetry",
    "config": {
      "virtualenvs.in-project": true,
      "installer.max-workers": 4
    },
    "plugins": ["poetry-plugin-shell", "poetry-plugin-export"]
  }
]
```

The docs for Poetry recommend installing it with [pipx](https://codifycli.com/resources/pipx) so that it has its own environment and can't be broken by a project. Codify adds pipx if it's not already installed and runs

```bash
pipx install poetry
```

which installs the `poetry` command in `~/.local/bin`. If you already have `poetry` working in your terminal (e.g. from Homebrew or Poetry's own installer), Codify will use that one and just update its plugins and settings.

Each `config` entry is set via `poetry config`, which validates the value and writes it to Poetry's own `config.toml` (`~/.config/pypoetry` on Linux, `~/Library/Application Support/pypoetry` on a Mac):

```bash
poetry config virtualenvs.in-project true
poetry config installer.max-workers 4
```

Use the names from `poetry config --list`. The resource reads back and compares only the settings you list. Remove a setting from the list to stop managing it (its value stays as it is). Destroying the resource runs `poetry config <name> --unset` for the settings in your config, restoring Poetry's defaults. The most popular setting is `virtualenvs.in-project`, which makes Poetry store each project's environment in a `.venv` folder next to `pyproject.toml`, so VS Code, PyCharm and Cursor pick it up without any setup. You can't manage package index passwords and tokens (`http-basic.*`, `pypi-token.*`) here. Set those yourself with `poetry config` so they end up in your keyring.

Plugins are installed into Poetry's environment via `pipx inject poetry <plugin>` (or `poetry self add <plugin>` if Poetry wasn't installed by pipx). Codify reads them back via `poetry self show plugins`. Two frequently used commands moved from Poetry to plugins in Poetry 2: `poetry shell` is now `poetry-plugin-shell` and `poetry export` (to a `requirements.txt`) is `poetry-plugin-export`.

## Destroying

Codify unsets the settings in your config, removes the plugins in your config and runs `pipx uninstall poetry`. It doesn't touch your projects, their `pyproject.toml` and `poetry.lock` files or their `.venv` folders. If pipx didn't install the Poetry you're using, Codify leaves it where it is and tells you so.

## Notes

- Poetry doesn't install Python. It uses the `python3` on your PATH, or the version a project asks for if [pyenv](https://codifycli.com/resources/pyenv) has it. `poetry env use 3.13` picks one for a project.
- Open a new terminal after the first install so `~/.local/bin` is on your PATH.
- [uv](https://codifycli.com/resources/uv) does the same job and is much faster. Many projects still use Poetry, and a `poetry.lock` in a repository means you want Poetry for it.
