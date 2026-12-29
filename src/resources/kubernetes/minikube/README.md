# minikube

[Kubernetes](https://kubernetes.io) is a system for running containers on a cluster of servers. Setting up a real cluster usually takes a lot of machines and work. [minikube](https://minikube.sigs.k8s.io) creates a small, single node Kubernetes cluster on your computer, running inside Docker or a virtual machine. People use it to learn Kubernetes, to test their YAML or Helm charts before using a shared cluster, and to run a whole app stack locally, the same way it runs in production.

Installs minikube, saves the driver, CPU, memory and Kubernetes version for new clusters, starts the cluster and enables the addons you list. Part of the [Kubernetes group](https://codifycli.com/resources/groups/kubernetes).

## How it works

```json
[
  { "type": "docker" },
  { "type": "kubectl" },
  {
    "type": "minikube",
    "driver": "docker",
    "cpus": 4,
    "memory": "8g",
    "addons": ["ingress", "metrics-server"]
  }
]
```

On macOS, Codify installs minikube with Homebrew (`brew install minikube`, which also installs kubectl). On Arch, it installs with pacman. On other Linux systems, Codify downloads `minikube-linux-amd64` (or `arm64`) from `https://storage.googleapis.com/minikube/releases/latest/`, checks its SHA-256 checksum, and installs it as `/usr/local/bin/minikube`, as on minikube's own install page.

`minikube config set` stores `driver`, `cpus`, `memory` and `kubernetesVersion` in `~/.minikube/config/config.json` (or under `$MINIKUBE_HOME` if set) so they're used by every subsequent `minikube start`:

```bash
minikube config set driver docker
minikube config set cpus 4
minikube config set memory 8g
```

Then, with `start` (on by default), Codify runs `minikube start`. The first start downloads a few hundred megabytes of images and takes a couple of minutes. `~/.kube/config` gets a `minikube` context added and selected, so `kubectl get nodes` works right away. Codify takes care of two things that typically cause the first `minikube start` to fail:

- **macOS with the docker driver**: Docker Desktop has to be running. If it is installed but closed, Codify opens it and waits until `docker info` answers.
- **Linux right after installing Docker**: the [docker](https://codifycli.com/resources/docker) resource adds you to the `docker` group, but that only counts after you log in again, so minikube can't reach Docker yet. Codify runs minikube with `sg docker -c 'minikube start'` until you do.

After the cluster is up, `addons` runs `minikube addons enable <name>` for each addon. The `ingress` addon gives you an Ingress controller, `metrics-server` lets `kubectl top` work and `dashboard` enables Kubernetes' web dashboard (open it with `minikube dashboard`). Addons that you enabled manually will remain enabled, and removing an addon from the list will disable it.

If the cluster is stopped (e.g. after a reboot), the next apply will start it again. Set `start` to `false` and Codify will run `minikube stop` to keep it stopped.

If you change `driver`, `cpus`, `memory` or `kubernetesVersion` later, it will only update the saved settings, which are then used for new clusters. Codify will tell you to run `minikube delete` and `minikube start` to rebuild your cluster, but it will not do this for you, because it would delete everything running in the cluster.

## Destroying

Destroying runs `minikube delete --all --purge`, which deletes all minikube clusters and everything deployed to them, removes their contexts from `~/.kube/config`, and deletes the `~/.minikube` folder (saved settings and downloaded images). It then uninstalls minikube the way Codify installed it. If minikube was installed some other way, it is left installed.

## Notes

- The docker driver is the easiest choice on both systems. Add the [docker](https://codifycli.com/resources/docker) resource before minikube. Without Docker, `vfkit` (macOS) or `kvm2` (Linux, with [libvirt](https://codifycli.com/resources/libvirt)) run the cluster in a virtual machine.
- Give the cluster at least 2 CPUs and 2 GB of memory. 4 GB or more is more comfortable once you run a database in it.
- Install [kubectl](https://codifycli.com/resources/kubectl) to work with the cluster. `minikube kubectl -- get pods` works too, but it downloads its own kubectl the first time.
- With the docker driver, services aren't reachable on `localhost` by default. Run `minikube service <name>` to open one, or `minikube tunnel` for `LoadBalancer` services and the ingress controller.
