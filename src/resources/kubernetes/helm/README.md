# helm

Helm is the package manager for Kubernetes. If you want to run an app like ingress-nginx, cert-manager or Prometheus on a cluster, you need to create dozens of YAML files (deployments, services, permissions, config). Helm packages those into a chart so that `helm install monitoring prometheus-community/kube-prometheus-stack` sets up the whole thing, `helm upgrade` moves it to a newer version and `helm uninstall` removes it again. Charts are distributed in repositories which you add to Helm by name.

This resource installs Helm, adds chart repositories you list and adds tab completion to your shell. Part of the [Kubernetes group](https://codifycli.com/resources/groups/kubernetes).

## How it works

```json
[
  {
    "type": "helm",
    "shellCompletion": true,
    "repositories": [
      { "name": "ingress-nginx", "url": "https://kubernetes.github.io/ingress-nginx" },
      { "name": "jetstack", "url": "https://charts.jetstack.io" }
    ]
  }
]
```

Installation methods vary by system:

- **macOS**: the `helm` formula from Homebrew (`brew install helm`).
- **Arch Linux**: the `helm` package from the official repositories.
- **Other Linux** (Debian, Ubuntu, Fedora): Codify does what Helm's install script (`get-helm-4`) does. It reads the newest release from `https://get.helm.sh/helm4-latest-version`, downloads `helm-<version>-linux-<amd64 or arm64>.tar.gz` from `get.helm.sh`, checks it against the published SHA-256 checksum and installs the `helm` binary inside it as `/usr/local/bin/helm`. Running the apply later won't upgrade it.

You add a repository with `helm repo add <name> <url> --force-update`, which also downloads the list of charts in the repository. You then install charts using the repository name, such as `jetstack/cert-manager`. If you change the URL of a repository, Codify will point the name to the new URL. Any repositories you added yourself will remain. You can run `helm repo update` periodically to see new chart versions.

Codify adds a line to the end of your `.zshrc` or `.bashrc` (on by default via `shellCompletion`) to enable Tab completion for Helm's commands, your releases and chart names. For bash:

```bash
command -v helm >/dev/null 2>&1 && source <(helm completion bash)
```

Like the [kubectl](https://codifycli.com/resources/kubectl) resource, the zsh line loads zsh's completion system first if your `.zshrc` doesn't. If you have written your own completion line, it's found and left as-is.

Helm talks to the cluster that `kubectl` points at (the current context in `~/.kube/config`). It doesn't require kubectl to be installed, but it is useful for seeing what a chart created.

## Destroying

When you run `codify destroy helm`, Codify asks which repositories to remove (`helm repo remove`), or whether to remove Helm itself. If you remove Helm itself, Codify removes the completion line from your startup file, and uninstalls Helm the way Codify installed it (Homebrew formula, pacman package or `/usr/local/bin/helm`). If Helm was installed from somewhere else (snap, the Buildkite apt repository), Codify leaves it alone with a message.

Any apps you installed with Helm will still run in your clusters. If you want them removed, run `helm uninstall <release>` first.

## Notes

- Helm 4 is the current major version. Charts made for Helm 3 install with it too.
- To try charts without a cloud account, add [minikube](https://codifycli.com/resources/minikube) for a cluster on your own computer.
- Many projects now publish charts to OCI registries instead of a repository (`helm install x oci://ghcr.io/...`). Those need no `helm repo add`.
