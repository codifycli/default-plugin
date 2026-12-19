n8n is a tool for automating work between apps, like Zapier, but you run it yourself. You build a workflow by dragging boxes (nodes) onto a canvas and connecting them: "when a GitHub issue is opened, post it to Slack", or "every morning, read a Google Sheet and email a summary". n8n has nodes for hundreds of services, including AI models, and runs your workflows on a schedule or when something happens.

It runs in Docker, a tool that runs programs in sealed-off containers so they don't spread files around your system. This template installs Docker and starts n8n in a container on this computer. It asks for your time zone (`UTC` by default), which n8n uses for scheduled workflows.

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

2. **Starts n8n** in a container named `n8n`, from the `n8nio/n8n:latest` image. Only programs on this computer can reach it (`127.0.0.1`), and it starts again after a reboot. Your time zone is passed in two variables, and your workflows and saved credentials go in a Docker volume, `n8n-data`, which is kept if the container is recreated.
   ```bash
   docker run --detach --name n8n --restart unless-stopped \
     -p 127.0.0.1:5678:5678 \
     -e GENERIC_TIMEZONE=UTC -e TZ=UTC \
     -v n8n-data:/home/node/.n8n n8nio/n8n:latest
   ```
   Open http://localhost:5678 and create the owner account.

Codify doesn't download newer versions of n8n on its own. To update, run `docker pull n8nio/n8n:latest && docker rm -f n8n` and apply the template again. The new container picks up the same volume, so your workflows are still there.

### Uninstalling

`codify uninstall @codify/n8n` removes the container and then Docker itself. Uninstalling Docker deletes every volume, so your workflows and the credentials saved in them are gone, along with any other containers and data you had in Docker. Download the workflows you want to keep first: each workflow's menu has a Download option that saves it as a JSON file. On Linux it also takes you back out of the `docker` group.
