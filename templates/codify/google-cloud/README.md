Google Cloud is Google's platform for running apps and data: Cloud Run for containers, GKE for Kubernetes, Firestore and Pub/Sub, and much more. The Google Cloud CLI, `gcloud`, is how you work with it from a terminal. Setting it up by hand takes a few detours: kubectl and the GKE sign-in plugin are separate installs, and your code needs a second sign-in that people usually find out about from an error message.

This template installs gcloud, signs you in and points it at your project. It asks what you build on Google Cloud and adds the matching tools, and offers Git and GitHub, an editor, an AI coding agent and a few aliases.

### What it does

1. **Sets up Git and GitHub** (on by default) with the [@codify/github](https://codifycli.com/templates/codify/github) template: your name and email on commits, a GitHub CLI login and an SSH key on your GitHub account.

2. **Installs gcloud** with Homebrew's `gcloud-cli` cask on macOS. On Linux Codify downloads Google's archive, unpacks it into `~/google-cloud-sdk` (`~` is your home folder) and runs its installer. The SDK's `bin` folder goes at the end of your PATH in `~/.zshrc` or `~/.bashrc`, because that's where components like kubectl end up.
   ```bash
   brew install --cask gcloud-cli
   ```

3. **Installs the components you asked for**: kubectl and the GKE auth plugin for Kubernetes, and the Firestore and Pub/Sub emulators. The emulators need Java, which gcloud asks you to install the first time you start one.
   ```bash
   gcloud components install kubectl gke-gcloud-auth-plugin
   ```

4. **Signs you in twice, in your browser.** The first sign-in is for the `gcloud` command. The second creates application default credentials, which your own code, client libraries, Terraform and the emulators use. Each is skipped when you're already signed in.
   ```bash
   gcloud auth login
   gcloud auth application-default login
   ```

5. **Sets your default project**, so commands without `--project` use it.
   ```bash
   gcloud config set project my-app-prod
   ```

6. **Installs Docker** if you build containers for Cloud Run (on by default; Docker Desktop is a large download on macOS), and **Terraform** if you manage infrastructure with it.

7. **Installs your editor and agent.** VS Code (the default) or Cursor gets Google's Cloud Code extension for Cloud Run and Kubernetes. Claude Code is installed unless you chose Codex or None.

8. **Adds shell aliases** (on by default): `gcp` for `gcloud`, `gcpp` to show the current project and account, `gcrd` for `gcloud run deploy`, and `k` for `kubectl` when you use GKE.

### Uninstalling

`codify uninstall @codify/google-cloud` removes gcloud (its PATH line, the cask on macOS and `~/google-cloud-sdk` on Linux) with its components, plus Docker, Terraform, the editor, the agent and the aliases if they were installed. Removing Docker deletes your local containers and images along with their data, so push anything you want to keep first. Your sign-ins and settings in `~/.config/gcloud` stay: delete that folder to sign out everywhere. Nothing in your Google Cloud project is changed.
