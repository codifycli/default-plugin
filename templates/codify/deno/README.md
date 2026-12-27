Deno is a program for running JavaScript and TypeScript on your computer, outside the browser (same job as Node.js). It's made by the original author of Node and includes a formatter (`deno fmt`), a linter (`deno lint`) and a test runner (`deno test`) so you don't have to install them separately. It can run `.ts` files without a build step, and scripts can't read your files or access the internet unless you give them permission. It also works with most npm packages.

This template installs and keeps Deno up to date and asks if you want to set up Git and GitHub, a Deno-aware code editor, an AI coding agent and a few short shell aliases.

### What it does

1. **Sets up Git and GitHub**, if you asked for it, using the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. This puts your name and email on commits and adds the GitHub CLI and an SSH key on your GitHub account.

2. **Installs Deno** into `~/.deno/bin` (`~` is your home folder). Codify downloads the newest release for your computer from Deno's GitHub releases and unzips it there, which is what Deno's own install script does. Later applies upgrade it when a new release is out. By hand:
   ```bash
   curl -fsSL https://deno.land/install.sh | sh
   ```

3. **Puts Deno on your PATH**, so typing `deno` works in any terminal. These lines go into `.zshrc` or `.bashrc`, unless Deno is already on your PATH there:
   ```bash
   # deno
   export DENO_INSTALL="$HOME/.deno"
   export PATH="$DENO_INSTALL/bin:$PATH"
   ```

4. **Installs a code editor**, if you picked one. VS Code and Cursor get the official Deno extension (`denoland.vscode-deno`), which brings Deno's type checking, linting and formatting into the editor. It turns itself on in folders that have a `deno.json`. WebStorm has Deno support built in.
   ```bash
   code --install-extension denoland.vscode-deno
   ```

5. **Installs an AI coding agent**, if you picked one: Claude Code or Codex. Both run in the terminal and need an account the first time you start them.

6. **Adds shell aliases**, if you wanted them: `dr` for `deno run`, `dw` for `deno run --watch`, `dt` for `deno task` and `dtest` for `deno test`.

Once it's done, you can create a project with `deno init my-app`, then `cd my-app` and `deno task dev`.

### Uninstalling

`codify uninstall @codify/deno` removes `~/.deno`, all commands installed with `deno install -g`, and the Deno lines from your shell startup file. The Deno package cache remains (see `deno info` for its location). Projects are untouched.
