MERN is a popular way to build web apps using JavaScript. MongoDB stores the data as JSON-like documents, Express handles the API on the server, React renders the pages in the browser, and Node.js runs the JavaScript outside the browser. The Express and React npm packages are installed in each project. Node.js and MongoDB must be installed on your computer.

Installing Node.js is easy. Installing MongoDB is more involved: since a license change, MongoDB is no longer shipped by Homebrew, so on a Mac it is installed from MongoDB's own Homebrew tap, and on Linux from MongoDB's package repository, which you add along with its signing key. Then you need to start it and keep it running. This template does all of that, and can also set up Git and GitHub, a code editor with the MongoDB extension, an AI coding agent, a browser and a few shell aliases.

### What it does

1. **Installs build tools on Debian and Ubuntu** (`curl` and `build-essential`), which some npm packages need to compile. On a Mac these come with the Xcode Command Line Tools.
   ```bash
   sudo apt install curl build-essential
   ```

2. **Sets up Git and GitHub** if you asked for it, with [@codify/github](https://codifycli.com/templates/codify/github): your name and email for commits, a GitHub CLI login, an SSH key added to your account and, if you like, one of your repositories cloned with its packages installed.

3. **Installs Node.js with nvm**, the Node Version Manager, which lets you keep several Node.js versions and switch between them. A Node.js you installed with nvm before is kept. Otherwise you get the newest LTS (long term support) release as the default.
   ```bash
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
   nvm install --lts
   nvm alias default <the version it installed>
   ```

4. **Installs MongoDB 8.0 and starts it.** It runs in the background, listens on port 27017 on this computer only and starts again when you restart. `mongosh` (the MongoDB shell) and the database tools (`mongodump`, `mongorestore`, `mongoimport`) come with it.

   On a Mac:
   ```bash
   brew tap mongodb/brew
brew trust mongodb/brew
brew install mongodb/brew/mongodb-community@8.0
   brew services start mongodb-community@8.0
   ```

   On Ubuntu, Codify writes MongoDB's repository to `/etc/apt/sources.list.d/mongodb-org.sources` and saves its key in `/etc/apt/keyrings/mongodb-server-8.0.asc`, then:
   ```bash
   sudo apt update
   sudo apt install mongodb-org
   sudo systemctl enable --now mongod
   ```
   Debian is the same with MongoDB's Debian packages. On Fedora, RHEL, Rocky and AlmaLinux the repository goes in `/etc/yum.repos.d/mongodb-org.repo` and `dnf` installs it. MongoDB has no packages for Arch, so the plan warns you there.

There are no users or passwords on the server. This is normal for development on your own computer. Your app connects using `mongodb://localhost:27017/<database>`.

5. **Installs a code editor** if you picked one. VS Code and Cursor get the MongoDB extension (browse collections and run queries from the editor), ESLint and Prettier, and these settings:
   ```json
   {
     "editor.formatOnSave": true,
     "editor.defaultFormatter": "esbenp.prettier-vscode",
     "editor.codeActionsOnSave": { "source.fixAll.eslint": "explicit" }
   }
   ```
   WebStorm is installed as it comes.

6. **Installs an AI coding agent**: Claude Code unless you picked Codex or None.

7. **Installs a web browser** if you picked one, with [@codify/browser](https://codifycli.com/templates/codify/browser).

8. **Adds shell aliases** if you asked for them: `nrd` for `npm run dev`, `nrb` for `npm run build`, `nt` for `npm test`, `mdb` for `mongosh` and `ll` for a detailed file list.

Once that's done, you can run `mongosh` to explore the database, and `npm create vite@latest my-app -- --template react` to set up the React side.

### Uninstalling

Running `codify uninstall @codify/mern-stack` will stop and uninstall MongoDB (including `mongosh` and the database tools on a Mac) and remove the MongoDB repository added by Codify on Linux. The databases are left on disk at `/var/lib/mongodb` on Linux and `$(brew --prefix)/var/mongodb` on a Mac. Remove that folder if you want to delete your databases. It will also uninstall Node.js and nvm as well as remove the editor, agent, browser and aliases you selected. Your projects will not be removed.
