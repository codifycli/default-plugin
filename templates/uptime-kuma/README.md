Uptime Kuma checks that your websites, APIs and servers are up, and tells you when one goes down. You add a "monitor" for each thing to watch (a web address, a port, a ping, a DNS name), and it checks it every minute or so, keeps a history of response times and sends an alert to Slack, Discord, email, Telegram or one of many other services when a check fails. It can also publish a status page.

It runs in Docker, a tool that runs programs in sealed-off containers so they don't spread files around your system. This template installs Docker and starts Uptime Kuma 2 in a container on this computer. It doesn't ask any questions.

### What it does

1. **Installs Docker.** On a Mac that's Docker Desktop, downloaded from Docker and installed with its license accepted for you (it's free for personal use, education and small businesses, larger companies need a paid plan).
   ```bash
   curl -o Docker.dmg https://desktop.docker.com/mac/main/arm64/Docker.dmg   # amd64 on Intel Macs
   hdiutil attach Docker.dmg
   sudo /Volumes/Docker/Docker.app/Contents/MacOS/install --accept-license --user $USER
   ```
   On Linux, Codify adds [Docker's package repository](https://docs.docker.com/engine/install/), installs Docker Engine and starts it. It also adds you to the `docker` group so you can run `docker` without `sudo`. Anyone in that group can control Docker, which is as good as admin rights on the machine. Log out and back in once for the group to take effect.
   ```bash
   sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
   sudo systemctl enable --now docker
   sudo usermod -aG docker $USER
   ```

2. **Starts Uptime Kuma** in a container named `uptime-kuma`. It listens on `127.0.0.1`, so only programs on this computer can open it, and it starts again after a reboot. Your monitors and their history are saved in a Docker volume, `uptime-kuma-data`, which is kept if the container is recreated.
   ```bash
   docker run --detach --name uptime-kuma --restart unless-stopped \
     -p 127.0.0.1:3001:3001 -v uptime-kuma-data:/app/data louislam/uptime-kuma:2
   ```
   Then open http://localhost:3001 and create the admin account.

To share a status page or reach the dashboard from another device, put a reverse proxy with HTTPS (Caddy or Nginx) in front of port 3001.

### Uninstalling

`codify uninstall @codify/uptime-kuma` removes the container and then Docker itself. Uninstalling Docker deletes every volume, so your monitors and their history are gone, along with any other containers and data you had in Docker. To keep the monitors, copy the data out first with `docker cp uptime-kuma:/app/data ./uptime-kuma-backup`. On Linux it also takes you back out of the `docker` group.
