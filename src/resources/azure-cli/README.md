# azure-cli

Azure is Microsoft's cloud: virtual machines, databases, Kubernetes clusters (AKS), web apps and the rest of what a company runs on rented servers. The Azure CLI is the `az` command, which does from a terminal what the Azure portal does in the browser. `az group create` makes a resource group, `az aks get-credentials` connects kubectl to a cluster and `az webapp up` deploys a site. Scripts, Terraform and CI pipelines lean on it too, since they can't click through the portal.

This resource installs the Azure CLI, adds the extensions you list, signs you in and picks the subscription your commands use by default.

## How it works

```json
[
  {
    "type": "azure-cli",
    "extensions": ["azure-devops", "containerapp"],
    "interactiveLogin": true,
    "subscription": "Contoso Production"
  }
]
```

How `az` gets installed depends on the system:

- **macOS**: Homebrew's `azure-cli` (`brew install azure-cli`). It's a cask now; older Homebrew versions install it as a formula.
- **Arch Linux**: the `azure-cli` package from the official repositories.
- **Debian and Ubuntu**: Microsoft's apt repository, set up the way Microsoft's install guide does it. Codify saves Microsoft's signing key as `/etc/apt/keyrings/microsoft-azure-cli.asc` and writes `/etc/apt/sources.list.d/azure-cli.sources`:

  ```
  Types: deb
  URIs: https://packages.microsoft.com/repos/azure-cli/
  Suites: noble
  Components: main
  Architectures: amd64
  Signed-By: /etc/apt/keyrings/microsoft-azure-cli.asc
  ```

  The suite is your release's codename (Ubuntu's for Linux Mint and Pop!_OS). When Microsoft hasn't published packages for it yet, Codify uses the newest one it has (`noble` for Ubuntu based systems, `bookworm` for Debian) and says so. Then it runs `apt-get install azure-cli`. If the repository is already set up, Codify uses it as it is.
- **RHEL, Rocky, AlmaLinux, CentOS Stream and Fedora**: Codify imports Microsoft's key with `rpm --import`, writes `/etc/yum.repos.d/azure-cli.repo` pointing at Microsoft's repository for your RHEL version (8, 9 or 10) and runs `dnf install azure-cli`. Microsoft doesn't support Fedora, so Fedora gets the RHEL 9 packages.

Extensions add commands that aren't in the CLI itself: `azure-devops` for boards, repos and pipelines, `containerapp` for Container Apps, `aks-preview` for the newest AKS features. Codify adds them with `az extension add --name <name> --yes`, where `--yes` accepts preview extensions without asking. `az extension list-available --output table` lists them all. Extensions you added yourself stay.

`interactiveLogin` runs `az login` when nobody is signed in yet. It opens your browser. On a Linux machine without a desktop (a server, a VM you reach over SSH) Codify runs `az login --use-device-code` instead, which prints a code to enter at `https://microsoft.com/devicelogin` from your phone or laptop. Newer versions of the CLI then ask which subscription to use, so keep an eye on the terminal. Setting `interactiveLogin` to `false` never signs you out.

`subscription` runs `az account set --subscription <name or id>`, so every command without `--subscription` goes there. It needs a signed in account: with `interactiveLogin` Codify signs you in first, otherwise the apply stops and says to run `az login`. `az account list --output table` shows the subscriptions your account can use.

## Destroying

`codify destroy azure-cli` asks which extensions to remove (`az extension remove`), or whether to remove the CLI itself. Removing it uninstalls the Homebrew cask (or formula) on macOS. On Linux it uninstalls the `azure-cli` package and deletes the repository file and key Codify wrote. Repository files you set up yourself stay. An `az` installed another way (pip, snap, Microsoft's script) is left alone with a message.

`~/.azure` stays: it holds your sign-in, settings and extensions. Run `az logout` first if you want to sign out, or delete the folder.

## Notes

- Microsoft builds the apt packages for amd64 and arm64 computers.
- For AKS, `az aks get-credentials --resource-group <group> --name <cluster>` adds the cluster to `~/.kube/config`. [kubectl](https://codifycli.com/resources/kubectl) and [helm](https://codifycli.com/resources/helm) then work with it.
- Running the apply again doesn't upgrade the CLI. `az upgrade` does, or `brew upgrade azure-cli` and `apt-get upgrade` the usual way.
- Working with Google Cloud or AWS too? See [gcloud](https://codifycli.com/resources/gcloud) and [aws-cli](https://codifycli.com/resources/aws-cli).
