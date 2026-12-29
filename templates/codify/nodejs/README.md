Node.js is a way to run JavaScript outside the browser. It's used to build web servers, command line tools, and the build steps behind most websites, and it includes npm, a tool for downloading JavaScript packages.

Many projects expect a specific version of Node.js, so this template uses nvm (Node Version Manager) rather than installing a system-wide copy of Node.js. nvm allows multiple versions of Node.js to be installed side by side in your home folder, and each project can use its own version.

This template installs nvm and keeps the Node.js you already have. If you have none, it installs the current LTS (long-term support) release, which most projects target. It asks no questions.

### What it does

1. **Installs nvm** with its official install script. The script copies nvm into `~/.nvm` (`~` is your home folder) and adds two lines to `~/.zshrc` or `~/.bashrc`, the file your terminal runs when it opens, so every new terminal can use it.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   ```
   ```bash
   export NVM_DIR="$HOME/.nvm"
   [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"  # This loads nvm
   ```

2. **Installs Node.js** when nvm has none yet: the newest LTS release, made the default so `node` and `npm` work in every new terminal. If you already installed a version with nvm, Codify keeps it and leaves your default alone. With versions installed but no default set, the newest one becomes the default. Applying the template again doesn't switch you to a newer LTS when one comes out.
   ```bash
   nvm install --lts            # only when nvm has no Node.js yet
   nvm alias default lts/*
   ```
   A project that needs another version can still have it: `nvm install 20 && nvm use 20`, or put the version in an `.nvmrc` file in the project and run `nvm use`.

### Uninstalling

Running `codify uninstall @codify/nodejs` asks whether to remove only some Node.js versions or nvm itself. If you choose to remove nvm, the `~/.nvm` directory is deleted, including all Node.js versions and packages installed globally with `npm install -g`, and the nvm lines are removed from your shell startup file. Your projects and their `node_modules` folders aren't touched.
