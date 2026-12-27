Kubernetes is a system that runs apps packaged as containers on a group of servers called a cluster. Running an app like an ingress controller, cert-manager or a Prometheus monitoring stack on Kubernetes involves dozens of YAML files. Helm is the package manager that bundles these files into a chart, so that `helm install` puts the whole app in the cluster, `helm upgrade` moves it to a new version and `helm uninstall` removes all of it again.

This template installs Helm and kubectl, adds the chart repositories used by most clusters and can spin up a small Kubernetes cluster on your computer so you can try charts. It asks if you want to add the repositories, and if you want a local cluster. It also offers a few aliases and an editor.

### What it does

1. **Start a local cluster** if you asked for one (the default), using the [minikube template](https://codifycli.com/templates/codify/minikube). It installs Docker, kubectl and minikube, starts a cluster with 2 CPUs and 4 GB of memory inside Docker, turns on the ingress and metrics-server addons and points kubectl at it. The first start downloads about 1 GB.

2. **Kubectl gets installed** with tab completion when you skip the local cluster, so Helm has something to talk to and you can see what a chart created. It uses whatever cluster `~/.kube/config` points at (`~` is your home folder). See the [kubectl resource](https://codifycli.com/resources/kubectl).

3. **Install Helm.** On a Mac it comes from Homebrew and on Arch Linux from the official repositories. On Debian, Ubuntu and Fedora, Codify does what Helm's own install script does: it reads the newest version from `https://get.helm.sh/helm4-latest-version`, downloads the archive for your CPU, checks its SHA-256 checksum and installs the binary as `/usr/local/bin/helm`.
   ```bash
   curl -fsSLO https://get.helm.sh/helm-v4.1.3-linux-amd64.tar.gz
   tar -xzf helm-v4.1.3-linux-amd64.tar.gz
   sudo install -m 755 linux-amd64/helm /usr/local/bin/helm
   ```

4. **Add tab completion for Helm** to the end of your `.zshrc` or `.bashrc`, so Tab completes commands, release names and charts. In bash the line is:
   ```bash
   command -v helm >/dev/null 2>&1 && source <(helm completion bash)
   ```

5. **Chart repositories get added** if you said yes. A repository is a website that lists charts. Adding one saves its address and downloads that list. Nothing gets installed in a cluster until you run `helm install`.
   ```bash
   helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
   helm repo add jetstack https://charts.jetstack.io
   helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
   helm repo add grafana https://grafana.github.io/helm-charts
   ```

6. **Set up your editor** if you picked VS Code or Cursor, with Microsoft's Kubernetes extension. It checks chart templates as you type and shows what's running in the cluster.

7. **Shell aliases come next** if you asked for them: `k` for kubectl, `h` for helm, `hls` for `helm list --all-namespaces` and `hup` for `helm upgrade --install`.

### Uninstalling

`codify uninstall @codify/helm` uninstalls Helm, its completion line and kubectl. If the local cluster is installed, it also uninstalls minikube and Docker, deleting the cluster and all containers and images on this computer, so export anything you need first.

Any apps that you installed with Helm will continue running in any cluster that survives the uninstall. If you want these apps removed, run `helm uninstall <release>` before uninstalling. Your `~/.kube/config` and list of chart repositories remain.
