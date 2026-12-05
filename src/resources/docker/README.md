# docker

[Docker](https://www.docker.com) runs applications in containers: small isolated environments that package an app with everything it needs. Developers use it to run databases and services locally and to build the images they deploy.

This resource installs Docker Desktop on macOS and Docker Engine on Linux. Both come with the `docker` command and Docker Compose.

## How it works

On macOS, Codify downloads the Docker Desktop disk image for your CPU and runs its command-line installer, as described in [Docker's documentation](https://docs.docker.com/desktop/setup/install/mac-install/#install-from-the-command-line). By default it accepts the license (`acceptLicense`) and sets Docker up for the current user (`useCurrentUser`), so Docker Desktop starts without asking for anything. The Docker CLI directory is added to your PATH.

On Linux, Codify adds Docker's package repository and installs Docker Engine, the CLI, containerd and the Buildx and Compose plugins with apt (Debian, Ubuntu) or dnf/yum (Fedora, RHEL, CentOS). It then starts the `docker` service and enables it at boot.

```json
[
  { "type": "docker" }
]
```

## Destroying

On macOS, destroying runs Docker Desktop's uninstaller and deletes its data, including `~/.docker`. On Linux, it stops the service, uninstalls the packages, removes Docker's repository and deletes `/var/lib/docker` and `/var/lib/containerd`. Images, containers and volumes are lost either way.

## Notes

- The macOS installer prints nothing while it runs and takes a few minutes.
- Docker Desktop is free for personal use, education and small businesses. Larger companies need a paid subscription; read the license before leaving `acceptLicense` on.
- On Linux, add your user to the `docker` group to run Docker without `sudo`.
