Excalidraw is an open source whiteboard where everything looks hand drawn. People use it for architecture diagrams, wireframes and quick sketches at excalidraw.com, and many apps (Notion, Obsidian plugins and plenty of internal tools) embed its editor through the `@excalidraw/excalidraw` React package. The repository holds both: the editor package and the excalidraw.com app built on it.

Running it from source is quick once the versions line up. The repository wants Node.js 22.13 or newer and pnpm 11, and a different pnpm or an older Node.js stops the install. This template installs both, clones Excalidraw and installs its dependencies, so the app runs on your computer and reloads as you change the code. It can also set up Git, a code editor and an AI coding agent, and asks where to put the project.

### What it does

1. **Sets up Git and GitHub**, if you asked for it, with [@codify/github](https://codifycli.com/templates/codify/github): your name and email on commits, a GitHub CLI login and an SSH key on your account.
2. **Installs Node.js** with nvm. Excalidraw's `package.json` asks for `>=22.13.0`. If your default Node.js already fits, it stays. Otherwise the newest release in that range is installed and becomes the default.
   ```bash
   nvm install --lts && nvm alias default lts/*
   ```
3. **Installs pnpm 11** with pnpm's install script, which puts it in `~/.local/share/pnpm` (`~/Library/pnpm` on a Mac) and adds that folder to your PATH in your shell's startup file. The repository names an exact pnpm 11 release in `packageManager`, and pnpm switches to it inside the project.
   ```bash
   curl -fsSL https://get.pnpm.io/install.sh | env PNPM_VERSION=11.28.12 sh -   # the newest 11 release
   ```
4. **Clones Excalidraw** into `~/projects/excalidraw` (`~` is your home folder), or the folder you picked. An existing clone is kept as it is.
   ```bash
   git clone https://github.com/excalidraw/excalidraw.git ~/projects/excalidraw
   ```
5. **Installs the dependencies** of every package in the workspace with the versions in `pnpm-lock.yaml`. It runs again only when the lockfile changes.
   ```bash
   cd ~/projects/excalidraw && pnpm install --frozen-lockfile
   ```
6. **Installs a code editor and an AI coding agent** if you picked them: VS Code, Cursor or WebStorm, and Claude Code or Codex. The repository's `AGENTS.md` and `CLAUDE.md` explain its layout and commands to the agents.

Afterwards, `pnpm start` in the project folder starts the excalidraw.com app at http://localhost:3001 and opens it in your browser (the port comes from the repository's `.env.development`). The editor lives in `packages/excalidraw` and the app around it in `excalidraw-app`, and saving a file in either reloads the page. Drawings are saved in your browser, so they survive a restart of the dev server. `pnpm test` runs the test suite.

### Uninstalling

`codify uninstall @github-projects/excalidraw` removes the agent and editor it installed, pnpm (its folder and the PATH lines in your shell's startup file) and nvm with the Node.js versions it installed. The `~/projects/excalidraw` folder stays, with its `node_modules`, so delete it yourself when you're done. pnpm's package store in `~/.local/share/pnpm/store` (`~/Library/pnpm/store` on a Mac) goes with pnpm's folder.
