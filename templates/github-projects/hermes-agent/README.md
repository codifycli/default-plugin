Hermes Agent is an open source AI agent from Nous Research. You chat with it in your terminal or a web page, and it can use tools on your computer for you. It runs on Python, and its terminal and web interfaces are written in JavaScript.

The project pins the exact versions of the tools it builds with: Python 3.14, Node.js, pnpm, ripgrep and FFmpeg. Its own setup script installs those versions inside the project, so they don't clash with the Python or Node.js you already have.

This template downloads Hermes Agent into a folder you pick and runs that setup for you, so you can start working on it straight away. It asks one question: where the project should go.

### What it does

1. **Installs the system packages** Hermes needs. On Debian and Ubuntu that means Git, Git LFS (for the large files in the repository), curl, build tools, xz and unzip. On a Mac it means Git LFS from Homebrew.
   ```bash
   sudo apt-get install -y git git-lfs curl build-essential xz-utils unzip   # Linux
   brew install git-lfs                                                       # macOS
   ```

2. **Clones the repository** into the folder you picked, `~/projects/hermes-agent` by default (`~` is your home folder).
   ```bash
   git clone https://github.com/NousResearch/hermes-agent.git ~/projects/hermes-agent
   ```

3. **Sets up the toolchain** with the project's own script. It downloads the pinned Python, Node.js and pnpm into `~/.hermes` and installs the Python dependencies. This is a script, so it's skipped once the Python environment exists.
   ```bash
   cd ~/projects/hermes-agent
   bash ./setup-hermes.sh --runtime-only
   ```

4. **Installs the JavaScript packages** for the terminal and web interfaces, using the pinned pnpm. This is also a script, and it's skipped once `node_modules` is there.
   ```bash
   scripts/run-in-hermes-env pnpm install --frozen-lockfile
   ```

When it's done, open a new terminal and start Hermes:
```bash
cd ~/projects/hermes-agent && source ./activate
hermes setup   # pick a model provider and tools
hermes
```
`source ./activate` sets up the pinned tools for that terminal only, so run it in every new one. `deactivate` puts the terminal back the way it was, and `just` lists the developer commands.

### Uninstalling

`codify uninstall @codify/hermes-agent` offers to remove the packages it installed (Git LFS and the build tools). The project folder and the toolchain in `~/.hermes` stay, so delete them yourself if you no longer need them.
