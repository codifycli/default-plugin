Data science in Python usually means working in notebooks: documents that mix code, its output and charts, so you can load some data, look at it and try the next idea one step at a time. JupyterLab is the app that opens them in your browser. The work itself is done by packages: pandas for tables of data, NumPy for numbers, matplotlib and seaborn for charts and scikit-learn for machine learning.

Those packages are best kept in a virtual environment (a virtualenv), a folder that belongs to one project, so they never clash with other projects or with the Python your system uses.

This template installs Python with uv and creates a workspace folder with its own virtualenv holding JupyterLab and those packages. It asks where the workspace goes, and offers a few extras: a book of example notebooks to learn from, Git and GitHub, a code editor, an AI coding agent and a web browser.

### What it does

1. **Installs uv and Python 3.14.** uv is a fast tool from Astral that installs Python itself. Afterwards `python` and `python3` run 3.14. On a Mac uv comes from Homebrew (`brew install uv`). On Linux, Codify first installs `git` and `curl` with apt, then runs Astral's install script.
   ```bash
   curl -LsSf https://astral.sh/uv/install.sh | sh
   uv python install 3.14 --default
   ```

2. **Sets up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email and adds an SSH key to your GitHub account.

3. **Writes `requirements.txt`** in your workspace, `~/projects/data-science` by default (`~` is your home folder). This file lists the packages to install. It's only written when it's missing, so the packages you add later are kept.
   ```
   numpy
   pandas
   matplotlib
   seaborn
   scikit-learn
   jupyterlab
   ipykernel
   ```

4. **Creates the virtualenv and installs the packages** into `.venv` inside the workspace. When you change `requirements.txt` and apply again, Codify installs it again.
   ```bash
   cd ~/projects/data-science
   python3 -m venv .venv
   .venv/bin/python -m pip install -r requirements.txt
   ```

5. **Downloads the Python Data Science Handbook** if you asked for it. These are Jake VanderPlas's notebooks on NumPy, pandas, matplotlib and scikit-learn, cloned into the workspace so JupyterLab can open them. Their own `requirements.txt` pins versions from 2016 that no longer install, so they run on the workspace's virtualenv instead.
   ```bash
   git clone https://github.com/jakevdp/PythonDataScienceHandbook.git ~/projects/data-science/PythonDataScienceHandbook
   ```

6. **Installs your code editor**, if you picked one. VS Code and Cursor get the Python and Jupyter extensions, so you can open notebooks right in the editor, plus these settings. PyCharm is installed with its defaults.
   ```bash
   code --install-extension ms-python.python
   code --install-extension ms-toolsai.jupyter
   ```
   ```json
   "python.defaultInterpreterPath": "${workspaceFolder}/.venv/bin/python",
   "jupyter.askForKernelRestart": false,
   "files.exclude": { "**/__pycache__": true, "**/.ipynb_checkpoints": true }
   ```

7. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **Installs Chrome, Firefox or Brave** if you picked a browser. JupyterLab works in the one you already have.

9. **Adds two shortcuts** to `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens. `dsenv` takes you to the workspace and turns on its virtualenv, and `dslab` starts JupyterLab there. Open the address it prints to see your notebooks.
   ```bash
   alias dsenv='cd ~/projects/data-science && . .venv/bin/activate'
   alias dslab='cd ~/projects/data-science && .venv/bin/jupyter lab --port=8888 --no-browser'
   ```

### Uninstalling

`codify uninstall @codify/python-data-scientist` removes the two shortcuts and anything else you said yes to: the editor, AI agent, browser and the Git and GitHub setup. It asks which Python versions to remove, or whether to remove uv itself. It also deletes `requirements.txt`, so copy it somewhere first if you added packages to it. The `.venv` folder, your notebooks and the cloned Handbook stay until you delete them.
