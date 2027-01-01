A container is an app bundled with everything it needs to run, so it works the same on any computer. Podman is a free program that builds and runs containers. It reads the same Dockerfiles and pulls the same images as Docker, and its commands are nearly identical (`podman run`, `podman build`, `podman ps`), so most Docker instructions work if you swap the word. It doesn't need a background service or a Docker Desktop license.

This template installs Podman, and on a Mac creates the small Linux virtual machine your containers run in. It asks how big that machine should be, whether to add podman-compose for `docker-compose.yml` files, and whether typing `docker` should run Podman.

### What it does

1. **Installs Podman.** On macOS with Homebrew, on Linux with your package manager (apt, dnf or pacman).
   ```bash
   brew install podman          # macOS
   sudo apt-get install podman  # Debian and Ubuntu
   ```

2. **Creates the Podman machine** (macOS only). Containers need a Linux kernel, which a Mac doesn't have, so Podman runs one in a virtual machine named `podman-machine-default`. The first time it downloads the machine's disk image, about 1 GB. Medium, the default, looks like this:
   ```bash
   podman machine init --now --cpus 4 --memory 8192 --disk-size 100
   ```
   Small uses 2 CPUs, 4 GB and 60 GB, Large 8 CPUs, 16 GB and 200 GB. If the machine is stopped the next time you apply (after a restart, say), it's started again. On Linux there is no machine: containers run directly on your computer.

3. **Installs podman-compose**, if you asked for it, so `podman compose up` can start the services in a `docker-compose.yml`.
   ```bash
   brew install podman-compose          # macOS
   sudo apt-get install podman-compose  # Debian and Ubuntu
   sudo dnf install podman-compose      # Fedora
   ```

4. **Points `docker` at Podman**, if you asked for it, with this line in your shell startup file (`~/.zshrc` or `~/.bashrc`):
   ```bash
   alias docker='podman'
   ```

Open a new terminal afterwards and check that it all works:

```bash
podman run --rm quay.io/podman/hello
```

### Uninstalling

`codify uninstall @codify/podman` removes the alias and podman-compose. On a Mac it then deletes the Podman machine with `podman machine rm --force`, along with every image, container and volume inside it, and uninstalls Podman. Export or push anything you want to keep first (`podman save`, `podman push`). On Linux, Podman is uninstalled but your images and containers in `~/.local/share/containers` stay until you delete them or run `podman system reset`.
