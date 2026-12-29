Like Node.js, Bun runs JavaScript and TypeScript. It also includes a built-in test runner, bundler and package manager. People choose Bun because it starts fast, it can run `.ts` files without a build step, and `bun install` is much faster than npm. Most Node.js projects run on Bun without any changes.

This template installs and updates Bun. It asks if you want Git and GitHub, an editor set up for Bun, an AI coding agent, and a few short aliases.

### What it does

1. **Set up Git and GitHub**, if you asked for it, with the [@codify/github](https://codifycli.com/templates/codify/github) template. This puts your name and email on commits and adds a GitHub CLI login and an SSH key on your GitHub account.

2. **Install Bun** the way its install script does, without needing curl. Codify downloads the release for your computer from [GitHub](https://github.com/oven-sh/bun/releases) and unzips it into `~/.bun/bin` (`~` is your home folder). The version is `latest`, so a later apply upgrades Bun when a new release is out.
   ```bash
   curl -fsSL https://bun.sh/install | bash
   ```

3. **Put Bun on your PATH** with these lines at the end of `~/.zshrc` or `~/.bashrc`, unless Bun is already on your PATH there:
   ```bash
   # bun
   export BUN_INSTALL="$HOME/.bun"
   export PATH="$BUN_INSTALL/bin:$PATH"
   ```

4. **Set up your editor**, if you picked one. VS Code and Cursor get the official Bun extension (`oven.bun-vscode`), which runs and debugs Bun scripts and tests. WebStorm supports Bun out of the box and is a large download.

5. **Install an AI coding agent.** You get Claude Code unless you chose Codex or None.

6. **Add shell aliases**, if you asked for them: `bi` for `bun install`, `bd` for `bun run dev`, `br` for `bun run`, `bt` for `bun test` and `bx` for `bunx`.

After the apply, open a new terminal and start a project with `mkdir my-app && cd my-app && bun init`.

### Uninstalling

`codify uninstall @codify/bun` removes `~/.bun`, which includes Bun, the packages installed globally via `bun add -g` and Bun's package cache, and removes the Bun lines from your startup files. If the editor, agent and aliases were installed, it removes them too. It doesn't touch your projects or their `node_modules` folders.
