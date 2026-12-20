OpenTakeoff is a free, open source app for construction takeoff and estimating. You open a set of plans, measure walls, floors, doors and windows on them, and turn those quantities into an estimate and a bid. It runs on your own computer, and AI models or your own AI agent (over MCP) can read the drawings for you. The backend is Python (FastAPI) and the interface is a React app built with Vite.

This template gets your computer ready to work on OpenTakeoff itself: it downloads the code, installs Python 3.12 and Node.js 24, installs the backend's, the frontend's and the MCP server's packages, and builds the frontend, so the local server starts with one command. It asks where to put the code, and can also set up Git and GitHub, a code editor and an AI coding agent.

### What it does

1. **Installs Python 3.12** with uv, a fast Python installer and package manager. OpenTakeoff's backend reads text in drawings with a library that has no build for Python 3.13 or newer yet, so its `requirements.txt` stops on those on purpose. uv adds 3.12 next to the Pythons you already have and doesn't change your default.
   ```bash
   brew install uv                                   # macOS
   curl -LsSf https://astral.sh/uv/install.sh | sh   # Linux
   uv python install 3.12
   ```

2. **Installs Node.js 24** with nvm, a tool that keeps several Node.js versions side by side. 24 is the version in OpenTakeoff's `.nvmrc`, which its CI builds with.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install 24
   nvm alias default 24
   ```

3. **Downloads OpenTakeoff's code** into `~/projects/opentakeoff` (`~` is your home folder).
   ```bash
   git clone https://github.com/Kentucky-ai/opentakeoff.git ~/projects/opentakeoff
   ```

4. **Sets up the backend.** Codify creates a virtual environment (a private folder of Python packages for one project) in `backend/.venv` with Python 3.12, then installs the backend's packages and its test tools into it, as OpenTakeoff's contributing guide does. The environment is created once; the packages are installed again when `requirements.txt` changes.
   ```bash
   cd ~/projects/opentakeoff
   uv venv backend/.venv --python 3.12 --seed
   backend/.venv/bin/python -m pip install -r backend/requirements.txt -r backend/requirements-dev.txt pytest
   ```

5. **Installs the frontend and the MCP server** exactly as their lockfiles list them, then builds the frontend into `backend/static`, where the local server serves it from. The build is skipped once it's there: run `npm run build` in `frontend/` again after you change the interface, or use `npm run dev` for hot reload.
   ```bash
   (cd frontend && npm ci && npm run build)
   (cd mcp && npm ci)
   ```

6. **Installs extras** if you picked them: VS Code, Cursor or PyCharm, Claude Code or Codex, and [Git with GitHub](https://codifycli.com/templates/codify/github) (your name and email on commits, the GitHub CLI and an SSH key).

Now you can start the local server from `~/projects/opentakeoff/backend` with `.venv/bin/python local_server.py`. It prints a one-use address (`http://127.0.0.1:8765/api/local/session?code=...`); open it within five minutes and that browser is signed in. The server only listens on your own computer, and your projects are kept in a `workspace` folder inside the clone unless you set `SPLINE_WORKSPACE` to another folder, as the contributing guide does with `~/OpenTakeoff`.

### Uninstalling

`codify uninstall @github-projects/opentakeoff` removes uv with the Pythons it installed and nvm with every Node.js version it installed. The `~/projects/opentakeoff` folder, with the virtual environment and any projects saved inside it, is never deleted, so remove it yourself when you're done with it.
