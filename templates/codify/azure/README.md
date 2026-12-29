Azure is Microsoft's cloud. It lets companies rent virtual machines, databases, Kubernetes clusters (AKS) and web hosting instead of running their own servers. The Azure CLI is the `az` command. It does everything the Azure portal does in a browser, but from a terminal, so you can script it or copy commands straight from Microsoft's docs.

This template installs the Azure CLI from Microsoft's own packages and signs you in. You're asked which extensions you want, whether you work with Kubernetes on AKS, build container images or use Terraform, and are offered Git and GitHub, an editor, an AI coding agent and a few aliases.

### What it does

1. **Set up Git and GitHub** if you asked for it, with the [Git + GitHub template](https://codifycli.com/templates/codify/github): your name and email on commits, the GitHub CLI and an SSH key added to your account.

2. **Installs the Azure CLI.** On a Mac it comes from Homebrew, and on Arch Linux from the official repositories. Debian and Ubuntu get Microsoft's apt repository: Codify saves Microsoft's signing key as `/etc/apt/keyrings/microsoft-azure-cli.asc` and writes `/etc/apt/sources.list.d/azure-cli.sources` with your release's codename (here Ubuntu 24.04):
   ```
   Types: deb
   URIs: https://packages.microsoft.com/repos/azure-cli/
   Suites: noble
   Components: main
   Architectures: amd64
   Signed-By: /etc/apt/keyrings/microsoft-azure-cli.asc
   ```
   On RHEL, Rocky, AlmaLinux and Fedora it adds Microsoft's rpm repository in `/etc/yum.repos.d/azure-cli.repo` instead. If Microsoft's repository is already set up, it's used as it is. Then:
   ```bash
   brew install azure-cli        # macOS
   sudo apt-get install azure-cli   # Debian and Ubuntu
   ```

3. **Add the extensions you picked.** Extensions are optional command groups: `containerapp` for Container Apps, `azure-devops` for Azure DevOps boards and pipelines, `aks-preview` for AKS features that aren't final yet, `ssh` to sign in to VMs with your Microsoft account. They go in `~/.azure/cliextensions` (`~` is your home folder).
   ```bash
   az extension add --name containerapp --yes
   ```

4. **Sign in to Azure.** `az login` opens your browser. When your account can see more than one subscription (a subscription is the billing account your resources live in), the terminal asks which one to use by default. On a Linux machine without a desktop, like a server you reach over SSH, it prints a code to enter at https://microsoft.com/devicelogin on your phone or laptop instead. This is skipped if you're already signed in.
   ```bash
   az login
   az login --use-device-code   # Linux without a desktop
   ```

5. **Install kubectl and Helm** if you work with AKS. kubectl is the command line for Kubernetes clusters, and Helm installs apps (charts) into them. Both get tab completion in your `.zshrc` or `.bashrc`. On macOS they come from Homebrew, and on most Linux systems Codify downloads the official release, checks its SHA-256 checksum and puts it in `/usr/local/bin`. See the [kubectl](https://codifycli.com/resources/kubectl) and [helm](https://codifycli.com/resources/helm) resources for the details.

6. **Docker and Terraform** are installed if you build container images or manage infrastructure with Terraform. Terraform's Azure provider uses the sign-in from step 4.

7. **Your editor** is installed if you picked one (VS Code or Cursor), together with the Azure Resources extension, which lists your subscriptions and resources in the sidebar.

8. **Your AI coding agent**, Claude Code or Codex, is installed unless you picked None.

9. **Shell aliases** are added if you asked for them: `azw` shows the signed in account and subscription, `azsubs` lists your subscriptions, `azrg` your resource groups, and `k` runs kubectl when you picked AKS.

### Uninstalling

`codify uninstall @codify/azure` removes the Azure CLI plus the repository file and key Codify added (your own files remain). It also removes the extras you chose (kubectl, Helm, Terraform, your editor and AI agent). If you chose Docker, removing it deletes all containers and images on this computer, so export anything you need first.

Settings and extensions are kept in `~/.azure`. Before uninstalling, run `az logout` to sign out. You can delete the folder if you don't want to keep your sign-in, settings or extensions. Nothing is removed from your Azure subscriptions.
