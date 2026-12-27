# azure-cli

Azure is Microsoft's cloud platform: virtual machines, databases, Kubernetes clusters (AKS), web apps and other resources you'd run on rented servers. The Azure CLI is the `az` command that lets you manage Azure resources from a terminal instead of the browser-based Azure portal. `az group create` makes a resource group, `az aks get-credentials` connects kubectl to a cluster and `az webapp up` deploys a site. It's also what you use in scripts, Terraform and CI pipelines that manage Azure resources.

This resource installs the Azure CLI, adds the extensions you list, signs you in and sets the default subscription used for commands.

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

The way `az` is installed depends on the system:

- **macOS**: Homebrew's `azure-cli` (`brew install azure-cli`). It's a cask now, and older Homebrew versions install it as a formula.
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

Extensions are commands not included with the CLI itself, for example `azure-devops` to manage Azure DevOps (repos, pipelines, boards), `containerapp` to manage Azure Container Apps, or `aks-preview` to manage the newest AKS features. Codify adds extensions via `az extension add --name <name> --yes`, where `--yes` accepts the terms of preview extensions without prompting. The `az extension list-available --output table` command lists all available extensions. Codify leaves extensions added by you alone.

If you're not signed in, `interactiveLogin` runs `az login`, which opens your browser. On a Linux machine without a desktop (e.g. a server or a VM accessed over SSH), Codify runs `az login --use-device-code` instead, which prints a code you can enter at `https://microsoft.com/devicelogin` from your phone or laptop. Newer versions of the CLI will prompt you to select a subscription, so watch the terminal. If `interactiveLogin` is set to `false`, you will not be signed out.

`subscription` sets the subscription context with `az account set --subscription <name or id>` for any command that doesn't set `--subscription`. The subscription must be for a signed in account. If `interactiveLogin` is set, Codify will sign you in before running `az account set`, otherwise it will fail the apply with a message to run `az login`. You can list the subscriptions available to your account with `az account list --output table`.

## Destroying

`codify destroy azure-cli` prompts to remove extensions (`az extension remove`) or the CLI itself. If you choose to remove the CLI, the Homebrew cask (or formula) is uninstalled on macOS. On Linux, the `azure-cli` package is uninstalled and the repository file and key written by Codify are removed. Repository files that you have created yourself are not touched. If `az` was installed by other means (pip, snap, Microsoft's script), it is left in place with a message.

Your sign-in, settings and extensions are all stored in `~/.azure`, and Codify leaves that folder in place. To sign out or remove this data, run `az logout` or delete the folder.

## Notes

- Microsoft builds the apt packages for amd64 and arm64 computers.
- For AKS, `az aks get-credentials --resource-group <group> --name <cluster>` adds the cluster to `~/.kube/config`. [kubectl](https://codifycli.com/resources/kubectl) and [helm](https://codifycli.com/resources/helm) then work with it.
- Running the apply again doesn't upgrade the CLI. `az upgrade` does, or `brew upgrade azure-cli` and `apt-get upgrade` the usual way.
- Working with Google Cloud or AWS too? See [gcloud](https://codifycli.com/resources/gcloud) and [aws-cli](https://codifycli.com/resources/aws-cli).
