# poetry

A Python project usually depends on other people's packages from PyPI. [Poetry](https://python-poetry.org) keeps track of them for you: you list what you need in `pyproject.toml`, `poetry add requests` adds one, and Poetry writes the exact versions it picked into `poetry.lock` so everyone on the project installs the same thing. It also creates a virtual environment for each project (a private copy of Python and its packages), so `poetry install` and `poetry run pytest` never touch the Python your system uses. When you want to publish a package of your own, `poetry build` and `poetry publish` do that too.

This resource installs Poetry with pipx, sets its global settings and adds Poetry plugins. Use [pyenv](https://codifycli.com/resources/pyenv) next to it if you need particular Python versions.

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

Poetry's docs recommend installing it with [pipx](https://codifycli.com/resources/pipx), which gives Poetry its own environment so a project can never break it. Codify does the same: it adds pipx if you don't have it and runs

```bash
pipx install poetry
```

which puts the `poetry` command in `~/.local/bin`. If `poetry` already works in your terminal (from Poetry's own installer or Homebrew), Codify keeps that one and only changes its settings and plugins.

Each entry in `config` is set with `poetry config`, so Poetry checks the value and writes it to its own `config.toml` (`~/.config/pypoetry` on Linux, `~/Library/Application Support/pypoetry` on a Mac):

```bash
poetry config virtualenvs.in-project true
poetry config installer.max-workers 4
```

The names are the ones `poetry config --list` shows. Only the settings you list are read back and compared. A setting you take out of the list stops being managed and keeps its value; destroying the resource runs `poetry config <name> --unset` for the ones still in your config, which puts Poetry's defaults back. The most popular one is `virtualenvs.in-project`: Poetry then keeps each project's environment in a `.venv` folder next to `pyproject.toml`, where VS Code, PyCharm and Cursor pick it up without any setup. Passwords and tokens for package indexes (`http-basic.*`, `pypi-token.*`) can't go here: set them with `poetry config` yourself so they end up in your keyring.

Plugins go into Poetry's environment with `pipx inject poetry <plugin>` (or `poetry self add <plugin>` for a Poetry that pipx didn't install), and Codify reads them back from `poetry self show plugins`. Poetry 2 took two commands people used a lot out of Poetry itself and into plugins: `poetry shell` is now `poetry-plugin-shell` and `poetry export` (for a `requirements.txt`) is `poetry-plugin-export`.

## Destroying

Codify unsets the settings in your config, removes the plugins in your config and runs `pipx uninstall poetry`. Your projects, their `pyproject.toml` and `poetry.lock` files and their `.venv` folders aren't touched. A Poetry that pipx didn't install is left where it is, and Codify tells you so.

## Notes

- Poetry doesn't install Python. It uses the `python3` on your PATH, or the version a project asks for if [pyenv](https://codifycli.com/resources/pyenv) has it. `poetry env use 3.13` picks one for a project.
- Open a new terminal after the first install so `~/.local/bin` is on your PATH.
- [uv](https://codifycli.com/resources/uv) does the same job and is much faster. Many projects still use Poetry, and a `poetry.lock` in a repository means you want Poetry for it.
