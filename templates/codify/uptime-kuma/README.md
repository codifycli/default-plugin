Uptime Kuma monitors your websites, APIs and servers and alerts you when they go down. You create a "monitor" for each thing you want to watch (a web address, a port, a ping, a DNS name) and it checks it every minute or so, records response times, and sends an alert to email, Telegram, Discord, Slack or one of many other services if the check fails. You can also publish a status page.

This template installs Docker, which runs programs in sealed-off containers that don't spread files around your system. Then it starts Uptime Kuma 2 in a container on this computer, without asking any questions.

### What it does

1. **Install Docker.** On a Mac, Codify downloads Docker Desktop from Docker and installs it with the license already accepted for you. Docker Desktop is free for personal use, education and small businesses, and larger companies need a paid plan.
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

2. **Start Uptime Kuma** in a container named `uptime-kuma`. It listens on `127.0.0.1`, so only programs on this computer can open it, and it starts again after a reboot. Your monitors and their history are saved in a Docker volume, `uptime-kuma-data`, which is kept if the container is recreated.
   ```bash
   docker run --detach --name uptime-kuma --restart unless-stopped \
     -p 127.0.0.1:3001:3001 -v uptime-kuma-data:/app/data louislam/uptime-kuma:2
   ```
   Then open http://localhost:3001 and create the admin account.

To share a status page or reach the dashboard from another device, put a reverse proxy with HTTPS (Nginx or Caddy) in front of port 3001.

### Uninstalling

The `codify uninstall @codify/uptime-kuma` command removes the container and then uninstalls Docker. Removing Docker removes all volumes, which deletes the monitors and their history, as well as any other containers and data you have in Docker. If you want to keep the monitors, copy out the data with `docker cp uptime-kuma:/app/data ./uptime-kuma-backup`. On Linux it also removes you from the `docker` group.
