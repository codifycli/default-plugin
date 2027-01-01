# podman

[Podman](https://podman.io) builds and runs containers, the same kind of packaged apps Docker runs. It reads the same Dockerfiles, pulls the same images and takes almost the same commands (`podman run`, `podman build`, `podman ps`). It has no background daemon and runs containers as your own user by default, and it's free for companies of any size, which is why many people use it in place of Docker Desktop.

This resource installs Podman. On macOS it also creates and starts the Podman machine, with the CPUs, memory and disk you pick.

## How it works

```json
[
  { "type": "podman", "cpus": 4, "memory": 8192, "diskSize": 100 }
]
```

Containers need a Linux kernel. On Linux, Podman uses yours: Codify installs the `podman` package with apt, dnf or pacman and that's all. The machine settings are ignored there.

A Mac has no Linux kernel, so Podman runs a small Linux virtual machine, the Podman machine, and your containers run inside it. Codify installs the `podman` formula with Homebrew and creates the machine, which downloads its disk image the first time:

```bash
brew install podman
podman machine init --now --cpus 4 --memory 8192 --disk-size 100
```

`--now` starts it right away. On later runs Codify reads the machine with `podman machine inspect`. A machine that's stopped (after a restart, for example) is started again. When `cpus`, `memory`, `diskSize` or `rootful` change, Codify stops the machine, changes it with `podman machine set` and starts it again. The disk can only grow. Set `machine` to `false` to install Podman without touching any machine.

`rootful` runs containers as root inside the machine. Rootless is safer and is the default; some tools written for Docker need rootful, for example to listen on ports below 1024.

## Destroying

On macOS, Codify removes the Podman machine (`podman machine rm --force`) and then the Homebrew formula. Every image, container and volume lives inside the machine, so they're deleted with it. Push or export what you want to keep first.

On Linux, Codify removes the `podman` package. Your images, containers and volumes in `~/.local/share/containers` and the settings in `~/.config/containers` stay. Run `podman system reset` first if you want them gone too.

## Notes

- Podman can stand in for [docker](https://codifycli.com/resources/docker): an [alias](https://codifycli.com/resources/alias) from `docker` to `podman` keeps scripts written for Docker working.
- `podman compose` runs `docker-compose.yml` files, but it needs a compose provider: install `podman-compose` (or Docker Compose) next to Podman. The [podman template](https://codifycli.com/templates/codify/podman) can do this.
- Only the default machine (`podman-machine-default`) is managed. Other machines you made with `podman machine init <name>` stay as they are.
