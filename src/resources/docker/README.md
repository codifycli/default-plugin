# docker

[Docker](https://www.docker.com) is a tool for running applications in containers, small isolated environments that include everything needed to run the app. Developers use Docker to run databases and services locally, and to build images that they deploy.

Installs Docker Desktop on macOS and Docker Engine on Linux. Includes the `docker` command and Docker Compose. Use [docker-container](https://codifycli.com/resources/docker-container) to run containers. Part of the [Docker group](https://codifycli.com/resources/groups/docker).

## How it works

On macOS, Codify downloads the Docker Desktop disk image for your CPU and runs the command-line installer, following [Docker's documentation](https://docs.docker.com/desktop/setup/install/mac-install/#install-from-the-command-line). By default, it accepts the license (`acceptLicense`) and configures Docker for the current user (`useCurrentUser`), so that Docker Desktop starts without prompting. Codify adds the Docker CLI directory to your PATH.

On Linux, Codify adds Docker's package repository and installs Docker Engine, the CLI, containerd and the Buildx and Compose plugins with apt (Debian, Ubuntu) or dnf/yum (Fedora, RHEL, CentOS). The `docker` service is then started and enabled at boot.

On Linux, Codify also adds you to the `docker` group (`addUserToGroup`, on by default), as [recommended](https://docs.docker.com/engine/install/linux-postinstall/) by Docker to allow running `docker` without `sudo`. This group allows anyone in it to control the Docker daemon, and thus gain root access to the machine. Turn it off if that matters on this machine. The group is applied to new login sessions, so log out and back in after the first apply. Until then Codify reaches Docker through `sg docker`, installing `util-linux-extra` for it on Ubuntu releases that no longer ship `sg`. Codify tracks the setting: turning it off later removes you from the group.

```json
[
  { "type": "docker" }
]
```

## Destroying

On macOS, destroying runs Docker Desktop's uninstaller and removes its data, including `~/.docker`. On Linux, it removes you from the `docker` group, stops the service, uninstalls the packages, removes Docker's repository and deletes `/var/lib/docker` and `/var/lib/containerd`. All images, containers and volumes are lost.

## Notes

- The macOS installer prints nothing while it runs and takes a few minutes.
- Docker Desktop is free for personal use, education and small businesses. Larger companies need a paid subscription. Read the license before leaving `acceptLicense` on.
- On macOS, `addUserToGroup` does nothing, because Docker Desktop's socket already belongs to you.
