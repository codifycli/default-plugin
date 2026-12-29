If you do data science in Python, you probably work in notebooks: documents that mix code, its output and charts, letting you load some data, look at it and try the next idea one step at a time. The app that opens them in your browser is JupyterLab, and the work is done by packages: pandas for tables of data, NumPy for numbers, matplotlib and seaborn for charts and scikit-learn for machine learning.

It's best to install those packages into a virtual environment (a virtualenv), a folder that belongs to a single project, so they don't conflict with other projects or the system's Python.

This template installs Python with uv and creates a workspace folder with its own virtualenv that includes JupyterLab and those packages. It asks for a location to create the workspace, and gives the option to add a book of example notebooks to learn from, Git and GitHub, a code editor, an AI coding agent and a web browser.

### What it does

1. **Install uv and Python 3.14.** uv is a fast tool from Astral that installs Python itself. Afterwards `python` and `python3` run 3.14. On a Mac uv comes from Homebrew (`brew install uv`). On Linux, Codify first installs `git` and `curl` with apt, then runs Astral's install script.
   ```bash
   curl -LsSf https://astral.sh/uv/install.sh | sh
   uv python install 3.14 --default
   ```

2. **Set up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email and adds an SSH key to your GitHub account.

3. **Write `requirements.txt`** in your workspace, `~/projects/data-science` by default (`~` is your home folder). This file lists the packages to install. It's only written when it's missing, so the packages you add later are kept.
   ```
   numpy
   pandas
   matplotlib
   seaborn
   scikit-learn
   jupyterlab
   ipykernel
   ```

4. **Create the virtualenv and install the packages** into `.venv` inside the workspace. When you change `requirements.txt` and apply again, Codify installs it again.
   ```bash
   cd ~/projects/data-science
   python3 -m venv .venv
   .venv/bin/python -m pip install -r requirements.txt
   ```

5. **Download the Python Data Science Handbook** if you asked for it. These are Jake VanderPlas's notebooks on NumPy, pandas, matplotlib and scikit-learn, cloned into the workspace so JupyterLab can open them. Their own `requirements.txt` pins versions from 2016 that no longer install, so they run on the workspace's virtualenv instead.
   ```bash
   git clone https://github.com/jakevdp/PythonDataScienceHandbook.git ~/projects/data-science/PythonDataScienceHandbook
   ```

6. **Install your code editor**, if you picked one. VS Code and Cursor get the Python and Jupyter extensions, so you can open notebooks right in the editor, plus these settings. PyCharm is installed with its defaults.
   ```bash
   code --install-extension ms-python.python
   code --install-extension ms-toolsai.jupyter
   ```
   ```json
   "python.defaultInterpreterPath": "${workspaceFolder}/.venv/bin/python",
   "jupyter.askForKernelRestart": false,
   "files.exclude": { "**/__pycache__": true, "**/.ipynb_checkpoints": true }
   ```

7. **Claude Code gets installed**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **If you picked a browser**, Chrome, Firefox or Brave is installed. JupyterLab works in the one you already have.

9. **Two shortcuts are added** to `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens. `dsenv` takes you to the workspace and turns on its virtualenv, and `dslab` starts JupyterLab there. Open the address it prints to see your notebooks.
   ```bash
   alias dsenv='cd ~/projects/data-science && . .venv/bin/activate'
   alias dslab='cd ~/projects/data-science && .venv/bin/jupyter lab --port=8888 --no-browser'
   ```

### Uninstalling

`codify uninstall @codify/python-data-scientist` removes the two shortcuts and everything else you agreed to install: the editor, AI agent, browser and the Git and GitHub setup. It asks which Python versions to remove, or whether to remove uv itself. It also deletes `requirements.txt`, so if you added packages to it, copy it somewhere first. The `.venv` folder, your notebooks and the cloned Handbook stay until you delete them.
