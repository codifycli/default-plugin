Reverse engineering means working out how a program does something without having its source code, by looking inside the finished app. REA (Reverse Engineer Anything) gives an AI coding agent such as Claude Code, Cursor or Codex the tools for that. Your agent can look inside native programs, JavaScript and Electron apps, .NET assemblies and websites, explain how a feature works, show the evidence and build a version of it for your project. The analysis runs on your computer.

This template installs REA and Node.js, the program REA runs on. It asks how you want REA: `cli` (the default) installs the published `rea` command, and `source` downloads REA's code and builds it, for contributing. For `source` it also asks where to put the code.

### What it does

1. **Installs build tools** on Debian or Ubuntu: Git, curl, compilers and Python.
   ```bash
   sudo apt-get install -y git curl build-essential python3
   ```

2. **Installs Node.js** with nvm, a tool that keeps several Node.js versions side by side. REA supports Node.js 22.23.4 or newer on 22, 24.22.1 or newer on 24, and 26.12.1 or newer, so Codify keeps the version you already have when it's one of those. Otherwise it installs the newest LTS (long-term support) release and makes it the default. nvm's install script, downloaded and run straight from GitHub, adds the lines that load nvm to `~/.zshrc` or `~/.bashrc` (`~` is your home folder).
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts            # only when no installed version fits
   nvm alias default 'lts/*'    # only when your default doesn't fit
   ```

3. **Installs the `rea` command** from npm if you chose `cli`. You get `rea` and `rea-agents`.
   ```bash
   npm install --global rea-agents
   ```
   Codify doesn't connect REA to your agent. Run `rea-agents setup` for that: it asks which agent you use, shows its plan and backs up your agent's configuration before changing it.

4. **Downloads REA's code** if you chose `source`.
   ```bash
   git clone https://github.com/morluto/rea.git ~/projects/rea
   ```

5. **Installs the Node.js version REA pins** in its `.nvmrc` file, which can differ from the default from step 2. Skipped if you have it.
   ```bash
   cd ~/projects/rea
   nvm install
   ```

6. **Installs REA's packages** with that version, exactly as listed in `package-lock.json`. This also sets up the project's Git hooks.
   ```bash
   npm ci
   ```

7. **Builds REA**, which compiles the CLI and the MCP server (the part your agent talks to). Skipped once a `dist` folder exists. You then run REA from the folder with `node scripts/rea.mjs`.
   ```bash
   nvm use && npm run build:cached
   ```

### Uninstalling

If `rea-agents setup` connected REA to your agent, run `rea uninstall` first, since Codify doesn't know about that change. For a `source` install, also delete `~/projects/rea` yourself: Codify never deletes a cloned project, and the uninstall stops at it while it's there. `codify uninstall @codify/rea` then asks which global npm packages to remove (`rea-agents`), which Node.js versions to remove or whether to remove nvm, and on Linux which of the packages from step 1 to remove. Removing nvm deletes `~/.nvm` with every Node.js version in it.
