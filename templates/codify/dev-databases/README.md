Most apps keep their data in a database, so while you build one you need a database on your own computer to test with.

You could install PostgreSQL or MySQL directly, but then it runs in the background all the time and is hard to remove completely. Docker runs each database in its own container, separate from the rest of your system, and deleting the container gets rid of it.

This template installs Docker and starts the databases you pick: PostgreSQL, MySQL, Redis, MongoDB, and Mailpit (a fake mail server that catches the emails your app sends). It also asks for one password for the database admin users.

### What it does

1. **Installs Docker.** On a Mac that's Docker Desktop, downloaded from Docker and installed with its license accepted for you. Docker Desktop is free for personal use, education and small businesses. Larger companies need a paid plan.
   ```bash
   curl -o Docker.dmg https://desktop.docker.com/mac/main/arm64/Docker.dmg   # amd64 on Intel Macs
   hdiutil attach Docker.dmg
   sudo /Volumes/Docker/Docker.app/Contents/MacOS/install --accept-license --user $USER
   ```
   On Linux, Codify adds [Docker's package repository](https://docs.docker.com/engine/install/), installs Docker Engine and starts it. It also adds you to the `docker` group so you can run `docker` without `sudo`. Anyone in that group can control Docker, which is as good as admin rights on the machine.
   ```bash
   sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo systemctl enable --now docker
   sudo usermod -aG docker $USER
   ```

2. **Starts each database you picked** in its own container. Only programs on this computer can connect to it (`127.0.0.1`). It starts again after a reboot, and its data lives in a Docker volume that's kept if the container is recreated. For PostgreSQL that's:
   ```bash
   docker run --detach --name dev-postgres --restart unless-stopped \
     -p 127.0.0.1:5432:5432 -e POSTGRES_PASSWORD=devpassword \
     -v dev-postgres-data:/var/lib/postgresql postgres:18
   ```
   The others work the same way:

   | Database | Container | Image | Address | Admin user |
   |---|---|---|---|---|
   | PostgreSQL | `dev-postgres` | `postgres:18` | `localhost:5432` | `postgres` |
   | MySQL | `dev-mysql` | `mysql:8.4` | `127.0.0.1:3306` | `root` |
   | Redis | `dev-redis` | `redis:8` | `localhost:6379` | none |
   | MongoDB | `dev-mongo` | `mongo:8` | `localhost:27017` | `admin` |
   | Mailpit | `dev-mailpit` | `axllent/mailpit` | http://localhost:8025 (inbox), `localhost:1025` (SMTP) | none |

   The password you gave (`devpassword` by default) is used for PostgreSQL, MySQL and MongoDB. Since nothing outside your computer can connect, a simple one is fine.

### Uninstalling

`codify uninstall @codify/dev-databases` removes the containers and then Docker itself, and uninstalling Docker deletes every volume, so the data in your databases is gone too. Back it up first if you need it, for example `docker exec dev-postgres pg_dumpall -U postgres > backup.sql`. On Linux it also takes you back out of the `docker` group.
