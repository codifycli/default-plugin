Kubernetes runs apps packaged as containers on a group of servers called a cluster. Getting an app like an ingress controller, cert-manager or a Prometheus monitoring stack running on one takes dozens of YAML files. Helm is the package manager that bundles those files into a chart: `helm install` puts the whole app in the cluster, `helm upgrade` moves it to a new version and `helm uninstall` takes all of it out again.

This template installs Helm and kubectl, adds the chart repositories most clusters use and can start a small Kubernetes cluster on your computer to try charts on. It asks whether you want that local cluster, whether to add the repositories, and offers an editor and a few aliases.

### What it does

1. **Starts a local cluster** if you asked for one (the default), with the [minikube template](https://codifycli.com/templates/codify/minikube). It installs Docker, kubectl and minikube, starts a cluster with 2 CPUs and 4 GB of memory inside Docker, turns on the ingress and metrics-server addons and points kubectl at it. The first start downloads about 1 GB.

2. **Installs kubectl** with tab completion when you skip the local cluster, so Helm has something to talk to and you can see what a chart created. It uses whatever cluster `~/.kube/config` points at (`~` is your home folder). See the [kubectl resource](https://codifycli.com/resources/kubectl).

3. **Installs Helm.** On a Mac it comes from Homebrew and on Arch Linux from the official repositories. On Debian, Ubuntu and Fedora, Codify does what Helm's own install script does: it reads the newest version from `https://get.helm.sh/helm4-latest-version`, downloads the archive for your CPU, checks its SHA-256 checksum and installs the binary as `/usr/local/bin/helm`.
   ```bash
   curl -fsSLO https://get.helm.sh/helm-v4.1.3-linux-amd64.tar.gz
   tar -xzf helm-v4.1.3-linux-amd64.tar.gz
   sudo install -m 755 linux-amd64/helm /usr/local/bin/helm
   ```

4. **Adds tab completion for Helm** to the end of your `.zshrc` or `.bashrc`, so Tab completes commands, release names and charts. In bash the line is:
   ```bash
   command -v helm >/dev/null 2>&1 && source <(helm completion bash)
   ```

5. **Adds the popular chart repositories** if you said yes. A repository is a website that lists charts. Adding one saves its address and downloads that list. Nothing gets installed in a cluster until you run `helm install`.
   ```bash
   helm repo add ingress-nginx https://kubernetes.github.io/ingress-nginx
   helm repo add jetstack https://charts.jetstack.io
   helm repo add prometheus-community https://prometheus-community.github.io/helm-charts
   helm repo add grafana https://grafana.github.io/helm-charts
   ```

6. **Installs your editor** if you picked VS Code or Cursor, with Microsoft's Kubernetes extension. It checks chart templates as you type and shows what's running in the cluster.

7. **Adds shell aliases** if you asked for them: `k` for kubectl, `h` for helm, `hls` for `helm list --all-namespaces` and `hup` for `helm upgrade --install`.

### Uninstalling

`codify uninstall @codify/helm` removes Helm, its completion line and kubectl. With the local cluster, it also removes minikube and Docker, which deletes the cluster and every container and image on this computer, so export anything you need first.

Apps you installed with Helm keep running in any cluster that outlives the uninstall. Run `helm uninstall <release>` first if you want them gone. Your list of chart repositories and `~/.kube/config` stay.
