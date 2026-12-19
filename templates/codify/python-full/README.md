Python is one of the most popular programming languages, used for websites, scripts, data work and AI. Most projects rely on packages, code other people wrote that you download. Put every project's packages in one place and sooner or later two projects need different versions of the same one.

uv solves that. It's a fast tool from Astral that installs Python itself, gives each project its own environment and installs the project's packages there. Ruff, from the same team, finds mistakes in your code and formats it.

This template installs Python with uv and ruff. It also asks about a few extras, all optional: Git and GitHub, a code editor, an AI coding agent, a web browser, shell aliases and local databases.

### What it does

1. **Sets up Git and GitHub** if you said yes, by running the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email, adds an SSH key to your GitHub account and can download one of your projects. Its page explains each step.

2. **Installs uv and Python 3.14.** Typing `python` or `python3` in a terminal then runs 3.14, and a project can still choose its own version with `uv python pin`. On a Mac uv comes from Homebrew (`brew install uv`). On Linux, Codify runs Astral's install script and also installs `curl` and `build-essential`, the compilers some Python packages need.
   ```bash
   curl -LsSf https://astral.sh/uv/install.sh | sh
   uv python install 3.14 --default
   ```

3. **Installs ruff** as a command you can run from any folder. uv keeps it in its own environment, so it never mixes with your projects' packages.
   ```bash
   uv tool install ruff
   ```

4. **Starts local databases** if you said yes. Docker runs programs in sealed-off containers, so a database can't clutter the rest of your computer. The [Local databases in Docker](https://codifycli.com/templates/codify/dev-databases) template installs Docker, asks which databases you want (PostgreSQL, MySQL, Redis, MongoDB or Mailpit) and a password, and starts each one so only this computer can reach it. For PostgreSQL that's:
   ```bash
   docker run -d --name dev-postgres --restart unless-stopped \
     -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=devpassword \
     -v dev-postgres-data:/var/lib/postgresql postgres:18
   ```

5. **Installs your code editor**, if you picked one. VS Code and Cursor get the Python and Ruff extensions and a setting that formats Python files and sorts imports every time you save. PyCharm is installed with its defaults.
   ```bash
   code --install-extension ms-python.python
   code --install-extension charliermarsh.ruff
   ```
   ```json
   "[python]": {
     "editor.defaultFormatter": "charliermarsh.ruff",
     "editor.formatOnSave": true,
     "editor.codeActionsOnSave": { "source.organizeImports": "explicit" }
   }
   ```

6. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you. Codify uses the official installer, which puts the command in `~/.local/bin` (`~` is your home folder).
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

7. **Installs Chrome, Firefox or Brave** if you picked a browser.

8. **Adds shell aliases** if you said yes. These are shortcuts that go in `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens:
   ```bash
   alias va='source .venv/bin/activate'
   alias uvr='uv run'
   alias py='python'
   alias ll='ls -lah'
   alias ..='cd ..'
   ```

### Uninstalling

`codify uninstall @codify/python-full` removes uv along with the Python versions and ruff, and anything else you said yes to: the editor, AI agent, browser, aliases and the Git and GitHub setup. On Linux it also removes `curl` and `build-essential`. If you ran local databases, Docker goes too, and every container and its data goes with it. Back up anything you want to keep first. Projects you created are never touched.
