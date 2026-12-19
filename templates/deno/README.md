Deno is a program that runs JavaScript and TypeScript on your computer, outside the browser, the same job Node.js does. It was started by Node's original author, and it comes with the tools you'd otherwise install one by one: a formatter (`deno fmt`), a linter (`deno lint`) and a test runner (`deno test`). It runs `.ts` files without a build step, and a script can't read your files or reach the internet unless you allow it. Most npm packages work too.

This template installs Deno and keeps it up to date. It asks whether you want Git and GitHub set up, a code editor that understands Deno, an AI coding agent and a few short shell aliases.

### What it does

1. **Sets up Git and GitHub**, if you asked for it, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template: your name and email on commits, the GitHub CLI and an SSH key on your GitHub account.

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

When it's done, start a project with `deno init my-app`, then `cd my-app` and `deno task dev`.

### Uninstalling

`codify uninstall @codify/deno` deletes `~/.deno`, along with any commands you installed with `deno install -g`, and takes the Deno lines out of your shell startup file. Deno's cache of downloaded packages stays behind (`deno info` shows where it is). Your projects stay where they are.
