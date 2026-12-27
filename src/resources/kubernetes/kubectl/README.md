# kubectl

Kubernetes runs apps packaged as containers on a group of servers called a cluster. It keeps the number of copies you asked for running, restarts the ones that crash and sends traffic to the healthy ones. `kubectl` is the command line you use to talk to a cluster: `kubectl get pods` lists what's running, `kubectl apply -f app.yaml` deploys, `kubectl logs` shows a container's output. Every Kubernetes cluster uses it, whether it runs in the cloud (EKS, GKE, AKS) or on your laptop.

This resource installs kubectl, adds tab completion to your shell and can pick which cluster kubectl talks to by default. Part of the [Kubernetes group](https://codifycli.com/resources/groups/kubernetes).

## How it works

```json
[
  {
    "type": "kubectl",
    "shellCompletion": true,
    "context": "minikube"
  }
]
```

How kubectl gets installed depends on the system:

- **macOS**: the `kubernetes-cli` formula from Homebrew (`brew install kubernetes-cli`).
- **Arch Linux**: the `kubectl` package from the official repositories.
- **Other Linux** (Debian, Ubuntu, Fedora): Kubernetes only packages kubectl in a repository per minor version, so Codify does what the Kubernetes docs suggest instead. It reads the newest release from `https://dl.k8s.io/release/stable.txt`, downloads that kubectl for your CPU (amd64 or arm64), checks it against the published SHA-256 checksum and installs it as `/usr/local/bin/kubectl`. Running the apply later won't upgrade it.

With `shellCompletion` (on by default), Codify adds one line to the end of your `.zshrc` or `.bashrc`, so pressing Tab completes commands, resource types and pod names. For zsh it is:

```bash
command -v kubectl >/dev/null 2>&1 && { (( $+functions[compdef] )) || { autoload -Uz compinit && compinit; }; source <(kubectl completion zsh); }
```

The `compinit` part is there because kubectl's zsh completion fails with `command not found: compdef` in a `.zshrc` that never loads zsh's completion system (Oh My Zsh loads it, a plain `.zshrc` often doesn't). A completion line you wrote yourself is found and left as it is. In bash, completion works best with the `bash-completion` package installed.

`context` runs `kubectl config use-context`. A context is a cluster plus the user to log in as, saved in `~/.kube/config`. Tools that create or connect to clusters add their own: `minikube start` adds `minikube`, `aws eks update-kubeconfig` adds the EKS cluster's ARN, `gcloud container clusters get-credentials` adds a GKE one. The apply stops with an error when the context isn't in the file yet, so put the tool that adds it before kubectl in your config. Leave `context` out to keep whatever is selected.

## Destroying

Destroying removes the completion line and uninstalls kubectl the way Codify installed it (the Homebrew formula, the pacman package or `/usr/local/bin/kubectl`). On macOS, when minikube from Homebrew still needs `kubernetes-cli`, it stays installed. A kubectl that came with something else, like Docker Desktop, snap or the gcloud SDK, is left alone. `~/.kube/config` is kept, since it holds the credentials for your clusters.

## Notes

- kubectl works with clusters one minor version older or newer than itself. If your company's cluster is much older, ask what version to use.
- For a cluster on your own computer, add [minikube](https://codifycli.com/resources/minikube). For Google's clusters, [gcloud](https://codifycli.com/resources/gcloud) can install the GKE login plugin.
