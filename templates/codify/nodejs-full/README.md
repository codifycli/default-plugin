Node.js is a JavaScript runtime that runs JavaScript outside the browser. It's what runs web servers, build tools and most of the JavaScript ecosystem. Nearly every project uses packages, code other people wrote that you download.

Projects expect different versions of Node.js, so this template installs it with nvm (Node Version Manager), which keeps several versions side by side. It also installs pnpm, a package manager that is faster than npm and stores each package only once on disk, sharing it between projects.

This template installs Node.js and pnpm, and asks about some optional extras: Git and GitHub, a code editor, an AI coding agent, a web browser, shell aliases and local databases.

### What it does

1. **Installs build tools on Linux.** On Debian and Ubuntu, Codify installs `curl` and `build-essential`, the compilers some npm packages need to build their native parts.
   ```bash
   sudo apt-get install -y curl build-essential
   ```

2. **Sets up Git and GitHub** if you said yes, by running the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email, adds an SSH key to your GitHub account and can download one of your projects with its packages installed.

3. **Installs nvm and Node.js.** If nvm already has a Node.js version, Codify keeps it and leaves your default alone. Otherwise it installs the newest LTS release, the long-term support version most projects target, and makes it the default. nvm lives in `~/.nvm` (`~` is your home folder) and its install script adds the lines that load it to `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens. Applying the template again later keeps the version you have, so run `nvm install --lts` yourself when you want a newer one.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts          # only when nvm has no Node.js yet
   nvm alias default lts/*
   ```

4. **Installs pnpm** with its official script, which puts it in `~/Library/pnpm` on a Mac or `~/.local/share/pnpm` on Linux and adds that folder to your shell startup file.
   ```bash
   curl -fsSL https://get.pnpm.io/install.sh | sh -
   ```

5. **Starts local databases** if you said yes. The [Local databases in Docker](https://codifycli.com/templates/codify/dev-databases) template installs Docker, asks which databases you want (PostgreSQL, MySQL, Redis, MongoDB or Mailpit) and a password, and runs each one in its own container that only this computer can reach.

6. **Installs your code editor**, if you picked one. VS Code and Cursor get the ESLint, Prettier and GitLens extensions, plus settings that format your file with Prettier and fix ESLint problems every time you save. WebStorm is installed with its defaults.
   ```bash
   code --install-extension dbaeumer.vscode-eslint
   code --install-extension esbenp.prettier-vscode
   code --install-extension eamodio.gitlens
   ```
   ```json
   "editor.formatOnSave": true,
   "editor.defaultFormatter": "esbenp.prettier-vscode",
   "editor.codeActionsOnSave": { "source.fixAll.eslint": "explicit" }
   ```

7. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and make changes for you. The official installers put the command in `~/.local/bin`.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **Installs Chrome, Firefox or Brave** if you picked a browser.

9. **Adds shell aliases** if you said yes. They go in `~/.zshrc` or `~/.bashrc`:
   ```bash
   alias ll='ls -lah'
   alias ..='cd ..'
   alias pn='pnpm'
   alias pd='pnpm dev'
   alias pb='pnpm build'
   alias pt='pnpm test'
   ```

### Uninstalling

Running `codify uninstall @codify/nodejs-full` removes nvm, deleting `~/.nvm` with all Node.js versions and global npm packages inside, and removes pnpm with its folder. It also removes anything else you agreed to, including the editor, AI agent, browser, aliases and Git and GitHub setup. On Linux, it offers to remove `curl` and `build-essential`. If you ran local databases, it uninstalls Docker, deleting all containers and their data, so back up any data you want to keep before uninstalling. It never deletes your projects.
