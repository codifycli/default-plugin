DeepSeek Harness (`dsh`) is DeepSeek's open-source agent harness. A language model on its own can only write text, and the harness is the program around it that lets it read and edit your files, run commands and keep a plan while it works. You talk to it in a Web UI in your browser.

The project is a developer preview and its authors expect breaking changes. Its [safety notice](https://github.com/deepseek-ai/deepseek-harness/blob/main/SAFETY.md) is worth reading first: the agent runs commands the model comes up with, and those can change or delete files it has access to. DeepSeek suggests running it in a virtual machine or another throwaway environment.

This template builds DeepSeek Harness from its source code, so you can run it or work on it. To just try it, `npx @deepseek-ai/dsh web` is enough. The template asks where to put the code.

### What it does

1. **Installs build tools** on Debian or Ubuntu: Git, curl, compilers and Python, which some packages need to build.
   ```bash
   sudo apt-get install -y git curl build-essential python3
   ```

2. **Installs Node.js**, the program that runs JavaScript outside a browser, with nvm, a tool that keeps several Node.js versions side by side. The project needs Node.js 24.22.3 or newer in the 24 line, or 26.13.1 or newer. If you already installed a version that fits with nvm, Codify keeps it, and only changes your default when the current one is too old. Otherwise it installs the newest LTS (long-term support) release and makes it the default. nvm's install script, downloaded and run straight from GitHub, adds the lines that load nvm to `~/.zshrc` or `~/.bashrc` (`~` is your home folder).
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts               # only when no installed version fits
   nvm alias default 'lts/*'       # only when your default doesn't fit
   ```

3. **Installs pnpm**, the package manager the project uses, with its official script. It goes in `~/Library/pnpm` on a Mac and `~/.local/share/pnpm` on Linux. Inside the project, pnpm switches to the version pinned in `package.json` by itself.
   ```bash
   curl -fsSL https://get.pnpm.io/install.sh | sh -
   ```

4. **Downloads the code** into the folder you picked.
   ```bash
   git clone https://github.com/deepseek-ai/deepseek-harness.git ~/projects/deepseek-harness
   ```

5. **Installs the project's packages**, exactly the versions in `pnpm-lock.yaml`. Codify skips this on later runs unless the lockfile or a `package.json` changed.
   ```bash
   cd ~/projects/deepseek-harness
   pnpm install --frozen-lockfile
   ```

6. **Builds it**, so the Web UI starts without building first. Skipped when the build output (`.dsh-build/client-build-environment.json` and `apps/web/dist`) is already there.
   ```bash
   pnpm run build:artifacts
   ```
   Then start it with `pnpm dsh web` in the project folder. It serves the Web UI at http://127.0.0.1:3080, where you add a DeepSeek API key under **Settings › Models**.

### Uninstalling

Codify never deletes a cloned project, so delete `~/projects/deepseek-harness` yourself before running `codify uninstall @codify/deepseek-harness`. While the folder is there, the uninstall stops at it and keeps the Linux packages. Then it removes pnpm along with the lines it added to your shell file, and asks which Node.js versions to remove or whether to remove nvm. Removing nvm deletes `~/.nvm`, with every Node.js version and global package in it. On Linux it also asks which of the packages from step 1 to remove.
