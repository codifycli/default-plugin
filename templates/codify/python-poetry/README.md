Python is one of the most popular programming languages. It's used for websites, scripts, data work and AI. Almost every project uses packages: code other people wrote that you download from PyPI. Many Python projects use Poetry to manage packages. The project lists what it needs in `pyproject.toml`, Poetry picks versions that work together and writes them to `poetry.lock`, and anyone who runs `poetry install` gets exactly the same set. Poetry also creates a virtual environment for each project: a private folder of packages, so two projects can need different versions of the same package without trouble.

The template installs Python and Poetry, and sets up Poetry the way most people end up wanting it. It also asks about Git and GitHub, a code editor, an AI coding agent and shell aliases, all optional.

### What it does

1. **Sets up Git and GitHub** if you said yes, using the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email, adds an SSH key to your GitHub account and can download one of your projects. If that project has a `poetry.lock`, `poetry install` runs in it once Poetry is installed.

2. **Installs Python with pyenv.** pyenv lets you keep several Python versions side by side. Codify installs it with its install script, adds three lines to your shell startup file (`~/.zshrc` or `~/.bashrc`) and builds the newest Python release, which then runs when you type `python`. Building takes a few minutes, and Codify first installs the libraries Python needs (with Homebrew on a Mac and your package manager on Linux).
   ```bash
   curl https://pyenv.run | bash
   pyenv install 3.14
   pyenv global 3.14
   ```

3. **Installs pipx and Poetry.** Poetry's own docs recommend pipx, which gives Poetry a private environment of its own so no project can break it. Both commands end up in `~/.local/bin` (`~` is your home folder). On a Mac pipx comes from Homebrew. On Linux it comes from your package manager.
   ```bash
   pipx install poetry
   ```

4. **Keeps each project's packages next to it.** By default Poetry hides virtual environments in a cache folder. With this setting it puts them in a `.venv` folder inside the project, where VS Code, Cursor and PyCharm find them without any setup, and deleting the project deletes its packages too.
   ```bash
   poetry config virtualenvs.in-project true
   ```

5. **Brings back `poetry shell` and `poetry export`.** Poetry 2 moved these two commands into plugins. `poetry shell` opens a terminal with the project's environment turned on, and `poetry export` writes a `requirements.txt` for tools that need one.
   ```bash
   pipx inject poetry poetry-plugin-shell poetry-plugin-export
   ```

6. **Installs your code editor**, if you picked one. VS Code and Cursor get Microsoft's Python extension (`code --install-extension ms-python.python`). PyCharm is installed with its defaults.

7. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you. Codify uses the official installer, which puts the command in `~/.local/bin`.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **Adds shell aliases** if you said yes: `poi` for `poetry install`, `poa` for `poetry add`, `por` for `poetry run` and `pot` for `poetry run pytest`.

When it finishes, open a new terminal and try `poetry new my-app`, then `poetry add requests` inside it.

### Uninstalling

Running `codify uninstall @codify/python-poetry` unsets `virtualenvs.in-project`, removes the two plugins and Poetry, removes pyenv and every Python it built (the whole `~/.pyenv` folder) and removes its lines from your shell startup file. If the template installed pipx, your editor or the AI agent, it removes those too. Your projects and their `.venv` folders stay, but a `.venv` built with pyenv's Python stops working once that Python is gone: delete it and run `poetry install` again after installing Python another way.
