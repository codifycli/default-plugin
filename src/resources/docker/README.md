# docker

[Docker](https://www.docker.com) runs applications in containers: small isolated environments that package an app with everything it needs. Developers use it to run databases and services locally and to build the images they deploy.

This resource installs Docker Desktop on macOS and Windows and Docker Engine on Linux. Both come with the `docker` command and Docker Compose. Run containers with [docker-container](https://codifycli.com/resources/docker-container). Part of the [Docker group](https://codifycli.com/resources/groups/docker).

## How it works

On macOS, Codify downloads the Docker Desktop disk image for your CPU and runs its command-line installer, as described in [Docker's documentation](https://docs.docker.com/desktop/setup/install/mac-install/#install-from-the-command-line). By default it accepts the license (`acceptLicense`) and sets Docker up for the current user (`useCurrentUser`), so Docker Desktop starts without asking for anything. The Docker CLI directory is added to your PATH.

On Linux, Codify adds Docker's package repository and installs Docker Engine, the CLI, containerd and the Buildx and Compose plugins with apt (Debian, Ubuntu) or dnf/yum (Fedora, RHEL, CentOS). It then starts the `docker` service and enables it at boot.

On Linux, Codify also adds you to the `docker` group (`addUserToGroup`, on by default), which is the setup [Docker recommends](https://docs.docker.com/engine/install/linux-postinstall/) so you can run `docker` without `sudo`. Anyone in this group can control the Docker daemon, and through it get root access to the machine. Turn it off if that matters on this machine. The group applies to new login sessions, so log out and back in after the first apply. Until then Codify reaches Docker through `sg docker`, and installs `util-linux-extra` for it on Ubuntu releases that no longer ship `sg`. Codify tracks the setting: turning it off later removes you from the group.

On Windows, Codify installs Docker Desktop with winget (`Docker.DockerDesktop`). It goes into `Program Files` for every user, so Windows asks for administrator rights. With `acceptLicense` on, Codify runs the installer with `install --quiet --accept-license`. Docker Desktop runs containers in WSL 2: install WSL first with the [wsl](https://codifycli.com/resources/wsl) resource. Codify doesn't change Docker Desktop's WSL integration yet (the setting that makes `docker` work inside your distributions), so turn it on in Docker Desktop's settings under Resources, WSL integration.

```json
[
  { "type": "docker" }
]
```

## Destroying

On macOS, destroying runs Docker Desktop's uninstaller and deletes its data, including `~/.docker`. On Linux, it removes you from the `docker` group, stops the service, uninstalls the packages, removes Docker's repository and deletes `/var/lib/docker` and `/var/lib/containerd`. On Windows, it runs `winget uninstall` and deletes `%USERPROFILE%\.docker`, `%APPDATA%\Docker`, `%APPDATA%\Docker Desktop` and `%LOCALAPPDATA%\Docker`. Images, containers and volumes are lost every time.

## Notes

- The macOS installer prints nothing while it runs and takes a few minutes.
- Docker Desktop is free for personal use, education and small businesses. Larger companies need a paid subscription; read the license before leaving `acceptLicense` on.
- On macOS and Windows, `addUserToGroup` does nothing. On macOS, Docker Desktop's socket already belongs to you.
- On Windows with WSL, a resource without a target that also runs on Linux goes to WSL, where this resource installs Docker Engine. Add `"target": "windows"` to get Docker Desktop on Windows instead.
