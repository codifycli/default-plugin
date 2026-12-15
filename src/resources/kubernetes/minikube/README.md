# minikube

[Kubernetes](https://kubernetes.io) runs containers on a cluster of servers, and setting up a real cluster takes a lot of machines and work. [minikube](https://minikube.sigs.k8s.io) gives you a small one on your own computer instead: a single node cluster that runs inside Docker or a virtual machine. People use it to learn Kubernetes, to test their YAML or Helm charts before they reach a shared cluster, and to run a whole app stack locally the way it runs in production.

This resource installs minikube, saves the driver, CPU, memory and Kubernetes version for new clusters, starts the cluster and turns on the addons you list. Part of the [Kubernetes group](https://codifycli.com/resources/groups/kubernetes).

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

Codify installs minikube with Homebrew on macOS (`brew install minikube`, which also brings kubectl) and pacman on Arch. On other Linux systems it downloads `minikube-linux-amd64` (or `arm64`) from `https://storage.googleapis.com/minikube/releases/latest/`, checks its SHA-256 checksum and installs it as `/usr/local/bin/minikube`, which is what minikube's own install page does.

`driver`, `cpus`, `memory` and `kubernetesVersion` are saved with `minikube config set` in `~/.minikube/config/config.json` (under `$MINIKUBE_HOME` if you set it), so a plain `minikube start` uses them every time:

```bash
minikube config set driver docker
minikube config set cpus 4
minikube config set memory 8g
```

With `start` (on by default) Codify then runs `minikube start`. The first start downloads a few hundred megabytes of images and takes a couple of minutes. minikube adds a `minikube` context to `~/.kube/config` and selects it, so `kubectl get nodes` works right after. Codify also handles the two things that usually make the first `minikube start` fail:

- **macOS with the docker driver**: Docker Desktop has to be running. If it is installed but closed, Codify opens it and waits until `docker info` answers.
- **Linux right after installing Docker**: the [docker](https://codifycli.com/resources/docker) resource adds you to the `docker` group, but that only counts after you log in again, so minikube can't reach Docker yet. Codify runs minikube with `sg docker -c 'minikube start'` until you do.

`addons` runs `minikube addons enable <name>` for each one, after the cluster is up. `ingress` gives you an Ingress controller, `metrics-server` makes `kubectl top` work and `dashboard` adds Kubernetes' web dashboard (`minikube dashboard` opens it). Addons you turned on by hand stay on, and taking one out of the list turns it off.

When the cluster is stopped (after a reboot, say), the next apply starts it again. Set `start` to `false` to keep it stopped: Codify runs `minikube stop`.

Changing `driver`, `cpus`, `memory` or `kubernetesVersion` later only updates the saved settings: minikube uses them for new clusters. Codify tells you to run `minikube delete` and `minikube start` to rebuild yours, and doesn't do it for you since that deletes everything running in it.

## Destroying

Destroying runs `minikube delete --all --purge`. That deletes every minikube cluster with everything you deployed to it, removes their contexts from `~/.kube/config` and deletes the `~/.minikube` folder (downloaded images and saved settings). Then it uninstalls minikube the way Codify installed it. A minikube installed some other way is left in place.

## Notes

- The docker driver is the easiest choice on both systems. Add the [docker](https://codifycli.com/resources/docker) resource before minikube. Without Docker, `vfkit` (macOS) or `kvm2` (Linux, with [libvirt](https://codifycli.com/resources/libvirt)) run the cluster in a virtual machine.
- Give the cluster at least 2 CPUs and 2 GB of memory. 4 GB or more is more comfortable once you run a database in it.
- Install [kubectl](https://codifycli.com/resources/kubectl) to work with the cluster. `minikube kubectl -- get pods` works too, but it downloads its own kubectl the first time.
- With the docker driver, services aren't reachable on `localhost` by default. Run `minikube service <name>` to open one, or `minikube tunnel` for `LoadBalancer` services and the ingress controller.
