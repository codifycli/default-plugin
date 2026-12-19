Kubernetes runs containers across many servers and keeps them running: it restarts what crashes, spreads the load and rolls out new versions. Most teams that use containers deploy to it. kubectl is the command you use to talk to a cluster, and minikube runs a small, single node cluster on your own computer, so you can learn Kubernetes or test your app without a cloud account.

Getting minikube running is easy to get almost right. The first `minikube start` usually fails because Docker Desktop isn't open on a Mac, or, on Linux, because you were just added to the `docker` group and that only counts after you log in again. This template handles both. It asks how much of your computer the cluster may use, and whether to add a few short aliases.

### What it does

1. **Installs Docker.** minikube runs the whole cluster inside one Docker container. On macOS that's Docker Desktop, a large download. On Linux, Codify installs Docker Engine and adds you to the `docker` group, which works like admin rights on the computer.

2. **Installs kubectl** with Homebrew on macOS and pacman on Arch. On other Linux systems Codify downloads the newest release from `dl.k8s.io`, checks its checksum and installs it as `/usr/local/bin/kubectl`. It also adds a line to `~/.zshrc` or `~/.bashrc` (`~` is your home folder) so Tab completes kubectl commands and pod names.

3. **Installs minikube and saves its settings**: the Docker driver and the size you picked (Small: 2 CPUs and 4 GB, Medium: 4 and 8 GB, Large: 6 and 12 GB). They go into `~/.minikube/config/config.json`, so a plain `minikube start` uses them every time.
   ```bash
   minikube config set driver docker
   minikube config set cpus 2
   minikube config set memory 4g
   ```

4. **Starts the cluster.** The first start downloads about 1 GB of images and takes a few minutes. On a Mac, Codify opens Docker Desktop and waits for it if it's closed. On Linux, it runs minikube through `sg docker` until you log in again. minikube adds a `minikube` context to `~/.kube/config` and selects it, so kubectl talks to the new cluster.
   ```bash
   minikube start
   ```

5. **Turns on two addons**: `ingress`, which routes web traffic to your services like a real cluster's load balancer, and `metrics-server`, which makes `kubectl top` work.
   ```bash
   minikube addons enable ingress
   minikube addons enable metrics-server
   ```

6. **Adds shell aliases**, if you asked: `k` for `kubectl`, `kgp` for `kubectl get pods`, `kl` for `kubectl logs`, `kx` for `kubectl exec -it` and `mk` for `minikube`.

After a reboot, run `minikube start` (or apply the template again) to bring the cluster back. `minikube stop` frees the memory when you're done for the day.

### Uninstalling

`codify uninstall @codify/minikube` runs `minikube delete --all --purge`, which deletes the cluster with everything you deployed to it and the `~/.minikube` folder, then uninstalls minikube and kubectl and removes the completion line and the aliases. Docker is uninstalled too, and every container and image on your computer goes with it, so save anything you need first. `~/.kube/config` stays, with the contexts of any other clusters you use.
