Kubernetes is a popular system for running containers across many servers. It handles the details of keeping containers running: restarting crashed containers, spreading load, and rolling out new versions. Most teams that use containers deploy to Kubernetes. You talk to a Kubernetes cluster using a command-line tool called kubectl. You can run a small single node Kubernetes cluster on your own computer using minikube, which is a great way to learn Kubernetes or to test your app without needing a cloud account.

It's easy to get minikube almost right. The first `minikube start` usually fails because Docker Desktop isn't open on a Mac, or, on Linux, because you were just added to the `docker` group and that only counts after you log in again. This template takes care of both, and asks how much of your computer the cluster may use and whether to add a few short aliases.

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

Run `minikube start` (or re-apply the template) after a reboot to bring the cluster back. Use `minikube stop` at the end of the day to free up memory.

### Uninstalling

`codify uninstall @codify/minikube` runs `minikube delete --all --purge` to delete the cluster along with everything you deployed to it and the `~/.minikube` folder, then uninstalls minikube and kubectl and removes the completion line and the aliases. It also uninstalls Docker, and every image and container on your computer goes with it, so make sure you save anything you need first. Your `~/.kube/config` is left intact with the contexts of any other clusters you use.
