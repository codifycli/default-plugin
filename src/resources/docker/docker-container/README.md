# docker-container

A Docker container is a program running from an image: a package with the program and everything it needs, like
`postgres:16` or `redis:7`. Developers run databases, queues and other services in containers so they don't have to
install them on their machine, and so every project can pin the version it needs.

This resource runs one container in the background (`docker run --detach`) and keeps it matching the config: the image,
published ports, environment variables, volumes, restart policy, command and network. Add one block per container.
Part of the [Docker group](https://codifycli.com/resources/groups/docker).

## How it works

Codify finds the container by `containerName` and compares it with `docker container inspect`. When it doesn't exist,
Codify runs it. Containers are labeled `codify.managed=true`, and `codify import` only picks up containers with that
label, so containers you start by hand with `docker run` are left alone.

Docker can't change a container's image, ports, environment, volumes, command or network once it is created. When one
of these changes, the plan recreates the container: Codify removes it and runs a new one. Anything the container wrote
outside a volume is lost, so keep data in a volume. The restart policy is the exception: Codify changes it in place with
`docker container update`.

The default restart policy is `unless-stopped`, so the container starts again after a reboot or after Docker restarts,
unless you stopped it yourself.

Environment variables are written to a temporary env file (readable only by you, deleted right after) and passed with
`--env-file`, so their values never show up in the command line. They are hidden in the plan too, which makes them a good
place for `${{ secrets.user.NAME }}` references.

```json
[
  {
    "type": "docker-container",
    "containerName": "dev-postgres",
    "image": "postgres:16",
    "ports": ["127.0.0.1:5432:5432"],
    "env": {
      "POSTGRES_USER": "dev",
      "POSTGRES_PASSWORD": "${{ secrets.user.PG_PASSWORD }}"
    },
    "volumes": ["pgdata:/var/lib/postgresql/data"]
  }
]
```

Codify doesn't pull a newer copy of a tag on every run. If `postgres:16` gets a patch release, run
`docker pull postgres:16` and remove the container (or change its config) to pick it up.

## Reaching Docker

The [docker](https://codifycli.com/resources/docker) resource is added to the config automatically when it's missing,
and is installed first.

On macOS, Codify starts Docker Desktop when it isn't running and waits for it, which can take a minute the first time.

On Linux, the docker resource adds you to the `docker` group by default, so docker runs without sudo. The group only
applies to new login sessions, so until you log out and back in Codify runs docker through `sg docker`. If you turned
`addUserToGroup` off, Codify runs docker commands as root during the apply. Plans can't run commands as root, though, so
the plan fails with an explanation when your user can't reach Docker.

## Destroying

Destroying runs `docker container rm --force`. Named volumes and mounted folders are kept, so a new container with the
same volume picks up where the old one left off. Remove a volume you no longer need with `docker volume rm <name>`.

## Notes

- `containerName` follows Docker's naming rule: letters, digits, `_`, `.` and `-`, starting with a letter or digit.
- Mounted folders can start with `~`. Relative paths aren't allowed, since it isn't clear what they'd be relative to.
- `network` must be an existing Docker network (`docker network create <name>`).
- Codify doesn't start a container you stopped with `docker stop`. Start it with `docker start <name>`.
