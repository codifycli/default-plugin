React is a JavaScript library for building websites and apps out of components, small pieces of interface you write once and reuse. Vite is the tool most new React projects start from: it creates the project, runs a local preview that updates as you save, and builds the finished site.

Both run on Node.js, which runs JavaScript outside the browser. This template installs Node.js with nvm (Node Version Manager), which keeps several versions side by side, and pnpm, a fast package manager for the packages a React project depends on.

This template installs Node.js and pnpm and adds a command that starts a new React app. It also asks about a few extras, all optional: Git and GitHub, a code editor, an AI coding agent, a web browser, shell aliases and downloading a project you already have.

### What it does

1. **Installs build tools on Linux.** On Debian and Ubuntu that's `curl` and `build-essential`, the compilers some npm packages need.
   ```bash
   sudo apt-get install -y curl build-essential
   ```

2. **Sets up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email and adds an SSH key to your GitHub account. Its own question about downloading a project is turned off here, since this template asks that itself.

3. **Installs nvm and Node.js.** If nvm already has a Node.js version, Codify keeps it and your default. Otherwise it installs the newest LTS release (the long-term support version most projects target) and makes it the default. nvm goes in `~/.nvm` (`~` is your home folder), and its script adds the lines that load it to `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens. A later apply keeps the version you have, so run `nvm install --lts` yourself when you want a newer one.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts          # only when nvm has no Node.js yet
   nvm alias default lts/*
   ```

4. **Installs pnpm** with its official script, into `~/Library/pnpm` on a Mac or `~/.local/share/pnpm` on Linux.
   ```bash
   curl -fsSL https://get.pnpm.io/install.sh | sh -
   ```

5. **Adds a `create-react-project` command**, an alias in your shell startup file. Run it in any folder and Vite asks for a name, then creates a React app written in TypeScript.
   ```bash
   alias create-react-project='pnpm create vite@latest --template react-ts'
   ```

6. **Installs your code editor**, if you picked one. VS Code and Cursor get the ESLint and Prettier extensions and settings that format with Prettier, indent with 2 spaces and fix ESLint problems on save. WebStorm is installed with its defaults.
   ```bash
   code --install-extension dbaeumer.vscode-eslint
   code --install-extension esbenp.prettier-vscode
   ```
   ```json
   "editor.formatOnSave": true,
   "editor.defaultFormatter": "esbenp.prettier-vscode",
   "editor.tabSize": 2,
   "editor.codeActionsOnSave": { "source.fixAll.eslint": "explicit" }
   ```

7. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that work in your terminal: they read your code and change it for you. The official installers put the command in `~/.local/bin`.
   ```bash
   curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
   curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
   ```

8. **Installs Chrome, Firefox or Brave** if you picked a browser.

9. **Adds shell aliases** if you said yes: `ll` for `ls -lah`, `..` for `cd ..`, `pn` for `pnpm`, `pd` for `pnpm dev`, `pb` for `pnpm build` and `pt` for `pnpm test`.

10. **Downloads your project** if you gave one. Codify clones it into the folder you picked and installs its packages with whatever the project uses (npm, pnpm, yarn or bun, read from its lockfile). An HTTPS address works without an SSH key.
    ```bash
    git clone https://github.com/you/web-app.git ~/projects/web-app
    cd ~/projects/web-app && pnpm install
    ```

### Uninstalling

`codify uninstall @codify/react-essentials` removes nvm, which deletes `~/.nvm` with every Node.js version and global npm package in it, pnpm and its folder, and the `create-react-project` alias. It also removes what you said yes to: the editor, AI agent, browser, aliases and the Git and GitHub setup. On Linux it offers to remove `curl` and `build-essential`. A downloaded project is never deleted. Codify reports it as an error and leaves the folder for you to delete if you want.
