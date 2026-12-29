Backstage is the open source developer portal that was built at Spotify and donated to the CNCF. Companies use it to maintain a catalog of all their services, docs and owners. This is also the repository where the core and hundreds of plugins are developed, so this is the setup you need to try a change to Backstage itself, or write a plugin against the latest code.

The first-time run trips people up on versions. The repository wants Node.js 24 or 26, pins its own Yarn 4 release (whereas `npm install -g yarn` gives you Yarn 1), and a few dependencies compile native code during the install. This template installs the right Node.js, sets up Yarn through Corepack so the repository's Yarn is used, clones Backstage and installs its dependencies. It can also set up Git, a code editor and an AI coding agent, and asks where to put the project.

### What it does

1. **Sets up Git and GitHub**, if you asked for it, with [@codify/github](https://codifycli.com/templates/codify/github): your name and email on commits, a GitHub CLI login and an SSH key on your account.
2. **Installs build tools on Linux.** A few packages are compiled during the install, which needs a compiler, make and Python. On a Mac the Xcode Command Line Tools cover this.
   ```bash
   sudo apt-get install -y git curl build-essential python3
   ```
3. **Installs Node.js** with nvm. Backstage's `package.json` accepts `^24.15.0 || ^26.13.0`. If your default Node.js already fits, it's kept. Otherwise the newest release in that range is installed and becomes the default.
   ```bash
   nvm install 24 && nvm alias default 24
   ```
4. **Sets up Yarn through Corepack**, the tool that comes with Node.js and runs the Yarn version a project asks for. Backstage's `package.json` says `"packageManager": "yarn@4.x"`, so inside the project `yarn` is Yarn 4. Outside of projects you get the newest stable Yarn.
   ```bash
   corepack enable yarn
   corepack install -g yarn@stable
   ```
5. **Clones Backstage** into `~/projects/backstage` (`~` is your home folder), or the folder you picked. An existing clone is kept.
   ```bash
   git clone https://github.com/backstage/backstage.git ~/projects/backstage
   ```
6. **Installs the dependencies** with the versions in `yarn.lock`, and only again when the lockfile changes. This is the long step.
   ```bash
   cd ~/projects/backstage && yarn install --immutable
   ```
7. **Installs a code editor and an AI coding agent** if you picked them: VS Code, Cursor or WebStorm, and Claude Code or Codex. Backstage's `AGENTS.md` tells the agents how the repository works.

When it finishes, you can run `yarn start` in the project folder to start the example app at http://localhost:3000 and its backend at http://localhost:7007. You can sign in as a guest. The backend starts its own temporary PostgreSQL, so you don't need to install a database. Each `yarn start` starts with an empty database. Backstage's contributing guide recommends running `yarn tsc` once to generate and check types before you change any code.

### Uninstalling

`codify uninstall @github-projects/backstage` removes the agent and editor that it installed, the `yarn` command (`corepack disable yarn`), nvm and all the Node.js versions that it installed, and asks before removing the apt packages on Linux. It does not delete the `~/projects/backstage` folder, and Yarn's downloads remain in `~/.cache/node/corepack`, so you'll have to remove those when you're done.
