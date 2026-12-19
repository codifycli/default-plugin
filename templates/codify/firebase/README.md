Firebase is Google's ready made backend for web and mobile apps: a database (Firestore), sign-in (Authentication), file storage, hosting and Cloud Functions, all managed with the `firebase` command. The Firebase emulators run all of it on your own computer, so you can build and test without touching your real project or paying for usage.

Setting this up by hand trips people up in a few places. The CLI is an npm package, so Node.js has to be installed first. The emulators are Java programs, and recent versions of the CLI won't start them without Java 21 or newer. And scripts that use the Admin SDK need a separate Google Cloud sign-in.

This template installs Node.js and the Firebase CLI. It asks whether you want the emulators and the Google Cloud CLI, and offers Git and GitHub, an editor, an AI coding agent and a few aliases.

### What it does

1. **Installs Node.js** with the [@codify/nodejs](https://codifycli.com/templates/codify/nodejs) template, which uses nvm and keeps a version you already have.

2. **Installs the Firebase CLI** as a global npm package.
   ```bash
   npm install -g firebase-tools
   ```

3. **Installs Java 21 for the emulators** (on by default). On macOS it comes from Homebrew and is made the default Java with jenv. On Ubuntu and Debian Codify installs `openjdk-21-jdk-headless` with apt. On other Linux systems, install Java 21 yourself before starting the emulators.
   ```bash
   sudo apt install openjdk-21-jdk-headless
   ```

4. **Installs and signs in the Google Cloud CLI**, if you asked for it. Every Firebase project is also a Google Cloud project, and gcloud lets you read Cloud Functions logs, manage permissions and export data. It opens your browser twice: once for the `gcloud` command, once for application default credentials, which the Admin SDK in your own scripts uses. Then it makes your Firebase project the default.
   ```bash
   gcloud auth login
   gcloud auth application-default login
   gcloud config set project my-app-1a2b3
   ```

5. **Sets up Git and GitHub**, if you asked, with the [@codify/github](https://codifycli.com/templates/codify/github) template. It can also clone one of your projects and install its packages.

6. **Installs your editor and agent.** VS Code or Cursor gets the ESLint extension, which `firebase init` sets up for Cloud Functions. Claude Code is installed unless you chose Codex or None.

7. **Adds shell aliases**, if you asked: `fbe` starts the emulators, `fbd` runs `firebase deploy` and `fbu` switches projects with `firebase use`.

Open a new terminal after the apply, run `firebase login`, then `firebase init` in a new folder.

### Uninstalling

`codify uninstall @codify/firebase` removes the Firebase CLI, Java 21, gcloud, the editor, the agent and the aliases it installed. Node.js from @codify/nodejs is removed too, with every Node.js version nvm installed. Your Firebase projects and their data online aren't touched, and gcloud's sign-ins in `~/.config/gcloud` stay.
