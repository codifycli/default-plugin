Google Cloud is Google's platform for running apps and data, including Cloud Run (containers), GKE (Kubernetes), Firestore, Pub/Sub, and more. You use the Google Cloud CLI (`gcloud`) from a terminal to work with Google Cloud. Setting it up by hand involves a few detours: you install kubectl and the GKE sign-in plugin separately, and you have to do a second sign-in in your code, which people usually learn about from an error message.

This template installs the gcloud CLI, signs you in and points it to your project. It asks you what you build on Google Cloud, adds the relevant tools, and offers Git and GitHub, an editor, an AI coding agent and a few aliases.

### What it does

1. **Set up Git and GitHub** (on by default) with the [@codify/github](https://codifycli.com/templates/codify/github) template: your name and email on commits, a GitHub CLI login and an SSH key on your GitHub account.

2. **Install gcloud** with Homebrew's `gcloud-cli` cask on macOS. On Linux, Codify downloads Google's archive, unpacks it into `~/google-cloud-sdk` (`~` is your home folder) and runs its installer. The SDK's `bin` folder goes at the end of your PATH in `~/.zshrc` or `~/.bashrc`, because that's where components like kubectl end up.
   ```bash
   brew install --cask gcloud-cli
   ```

3. **Add the components you asked for**: kubectl and the GKE auth plugin for Kubernetes, and the Firestore and Pub/Sub emulators. The emulators need Java, which gcloud asks you to install the first time you start one.
   ```bash
   gcloud components install kubectl gke-gcloud-auth-plugin
   ```

4. **Sign in twice, in your browser.** The first sign-in is for the `gcloud` command. The second creates application default credentials, which your own code, client libraries, Terraform and the emulators use. Each is skipped when you're already signed in.
   ```bash
   gcloud auth login
   gcloud auth application-default login
   ```

5. **Set your default project**, so commands without `--project` use it.
   ```bash
   gcloud config set project my-app-prod
   ```

6. **Install Docker** if you build containers for Cloud Run (on by default; Docker Desktop is a large download on macOS), and **Terraform** if you manage infrastructure with it.

7. **Install your editor and agent.** VS Code (the default) or Cursor gets Google's Cloud Code extension for Cloud Run and Kubernetes. Claude Code is installed unless you chose Codex or None.

8. **Add shell aliases** (on by default): `gcp` for `gcloud`, `gcpp` to show the current project and account, `gcrd` for `gcloud run deploy`, and `k` for `kubectl` when you use GKE.

### Uninstalling

`codify uninstall @codify/google-cloud` removes gcloud (the cask on macOS, `~/google-cloud-sdk` on Linux and its PATH line) with its components, plus Terraform, Docker, the agent, the editor and the aliases if they were installed. If Docker is removed, your local images and containers and their data are deleted, so push anything you want to keep before uninstalling. Your settings and sign-ins in `~/.config/gcloud` are not removed, so delete that folder to sign out everywhere. Nothing is changed in your Google Cloud project.
