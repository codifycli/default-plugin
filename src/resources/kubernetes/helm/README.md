# helm

Helm is the package manager for Kubernetes. Running an app like ingress-nginx, cert-manager or Prometheus on a cluster takes dozens of YAML files (deployments, services, permissions, config). Helm bundles them into a chart, so `helm install monitoring prometheus-community/kube-prometheus-stack` sets up the whole thing, `helm upgrade` moves it to a newer version and `helm uninstall` takes it all out again. Charts are published in repositories, which you add to Helm by name.

This resource installs Helm, adds the chart repositories you list and adds tab completion to your shell. Part of the [Kubernetes group](https://codifycli.com/resources/groups/kubernetes).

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

How Helm gets installed depends on the system:

- **macOS**: the `helm` formula from Homebrew (`brew install helm`).
- **Arch Linux**: the `helm` package from the official repositories.
- **Other Linux** (Debian, Ubuntu, Fedora): Codify does what Helm's install script (`get-helm-4`) does. It reads the newest release from `https://get.helm.sh/helm4-latest-version`, downloads `helm-<version>-linux-<amd64 or arm64>.tar.gz` from `get.helm.sh`, checks it against the published SHA-256 checksum and installs the `helm` binary inside it as `/usr/local/bin/helm`. Running the apply later won't upgrade it.

Each repository is added with `helm repo add <name> <url> --force-update`, which also downloads its list of charts. After that you install charts by repository name, like `jetstack/cert-manager`. When you change a repository's URL, Codify points the name at the new URL. Repositories you added yourself stay. Run `helm repo update` now and then to see new chart versions.

With `shellCompletion` (on by default) Codify adds one line to the end of your `.zshrc` or `.bashrc`, so Tab completes Helm's commands, your releases and chart names. For bash it is:

```bash
command -v helm >/dev/null 2>&1 && source <(helm completion bash)
```

The zsh line also loads zsh's completion system first when your `.zshrc` doesn't, the same way the [kubectl](https://codifycli.com/resources/kubectl) resource does. A completion line you wrote yourself is found and left alone.

Helm talks to the cluster `kubectl` points at (the current context in `~/.kube/config`). It doesn't need kubectl to be installed, but you'll want it to see what a chart created.

## Destroying

`codify destroy helm` asks which repositories to remove (`helm repo remove`), or whether to remove Helm itself. Removing Helm takes the completion line out of your startup file and uninstalls it the way Codify installed it: the Homebrew formula, the pacman package or `/usr/local/bin/helm`. A Helm that came from somewhere else (snap, the Buildkite apt repository) is left alone with a message.

The apps you installed with Helm keep running in your clusters. Run `helm uninstall <release>` first if you want them gone.

## Notes

- Helm 4 is the current major version. Charts made for Helm 3 install with it too.
- To try charts without a cloud account, add [minikube](https://codifycli.com/resources/minikube) for a cluster on your own computer.
- Many projects now publish charts to OCI registries instead of a repository (`helm install x oci://ghcr.io/...`). Those need no `helm repo add`.
