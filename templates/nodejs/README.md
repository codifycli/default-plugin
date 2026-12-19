Node.js runs JavaScript outside the browser. People use it to build web servers, command line tools and the build steps behind most websites, and it comes with npm, the tool that downloads JavaScript packages.

Projects often expect a particular version of Node.js, so instead of installing one copy system wide this template uses nvm (Node Version Manager). nvm keeps several versions side by side in your home folder and lets each project pick its own.

This template installs nvm and keeps the Node.js you already have with it. When you have none, it installs the current LTS (long-term support) release, the version most projects target. It asks no questions.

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

`codify uninstall @codify/nodejs` asks whether to remove only some Node.js versions or nvm itself. Removing nvm deletes `~/.nvm`, with every Node.js version and every package you installed globally with `npm install -g`, and takes the nvm lines out of your shell startup file. Your projects and their `node_modules` folders aren't touched.
