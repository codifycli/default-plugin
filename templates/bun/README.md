Bun runs JavaScript and TypeScript, like Node.js, and has its own package manager, bundler and test runner built in. People pick it because it starts fast, runs `.ts` files without a build step, and `bun install` is much quicker than npm. Most Node.js projects run on it unchanged.

This template installs Bun and keeps it up to date. It asks whether you also want Git and GitHub, an editor set up for Bun, an AI coding agent and a few short aliases.

### What it does

1. **Sets up Git and GitHub**, if you asked for it, with the [@codify/github](https://codifycli.com/templates/codify/github) template: your name and email on commits, a GitHub CLI login and an SSH key on your GitHub account.

2. **Installs Bun** the way its install script does, without needing curl. Codify downloads the release for your computer from [GitHub](https://github.com/oven-sh/bun/releases) and unzips it into `~/.bun/bin` (`~` is your home folder). The version is `latest`, so a later apply upgrades Bun when a new release is out.
   ```bash
   curl -fsSL https://bun.sh/install | bash
   ```

3. **Puts Bun on your PATH** with these lines at the end of `~/.zshrc` or `~/.bashrc`, unless Bun is already on your PATH there:
   ```bash
   # bun
   export BUN_INSTALL="$HOME/.bun"
   export PATH="$BUN_INSTALL/bin:$PATH"
   ```

4. **Sets up your editor**, if you picked one. VS Code and Cursor get the official Bun extension (`oven.bun-vscode`), which runs and debugs Bun scripts and tests. WebStorm supports Bun out of the box and is a large download.

5. **Installs an AI coding agent**: Claude Code unless you chose Codex or None.

6. **Adds shell aliases**, if you asked: `bi` for `bun install`, `bd` for `bun run dev`, `br` for `bun run`, `bt` for `bun test` and `bx` for `bunx`.

Open a new terminal after the apply, then start a project with `mkdir my-app && cd my-app && bun init`.

### Uninstalling

`codify uninstall @codify/bun` deletes `~/.bun`, which holds Bun, the packages you installed globally with `bun add -g` and Bun's package cache, and takes the Bun lines out of your startup files. It also removes the editor, the agent and the aliases if they were installed. Your projects and their `node_modules` folders stay.
