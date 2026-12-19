Get this computer onto your own private network, so you can reach it from your laptop or phone wherever you are: SSH into a home server from a café, or open a dev server on your desktop from another room. You don't have to open ports on your router. The template installs Tailscale, signs this computer in and gives it a name. On Linux it can also let your other devices SSH in through Tailscale.

It asks two things: the name this computer should have on your network, and (on Linux) whether to turn on Tailscale SSH.

### Before you apply

You need a Tailscale account. It's free for personal use, and you create it the first time you sign in with Google, Microsoft, GitHub or Apple. During the apply Tailscale prints a link: open it on any device and sign in. Your account's private network is called a tailnet, and every device you sign in with the same account joins it.

### What it does

1. **Installs Tailscale.**
   - On a Mac it installs Tailscale's standalone app (the version Tailscale recommends, also on https://tailscale.com/download/mac) into `/Applications`. The first time the app opens, macOS asks you to allow a VPN configuration and Tailscale's network extension. Codify opens the app and waits while you click Allow.
   - On Linux it runs Tailscale's install script, which adds Tailscale's package repository so updates come with your normal system updates, and starts the background service:
     ```bash
     curl -fsSL https://tailscale.com/install.sh | sh
     sudo systemctl enable --now tailscaled
     ```
     The script is downloaded from tailscale.com and run as root, like any `curl | sh` installer.

2. **Lets you use `tailscale` without sudo** (Linux). Your user becomes Tailscale's operator, so `tailscale status`, `up` and `down` work without typing your password.
   ```bash
   sudo tailscale set --operator=$USER
   ```

3. **Names the computer**, if you gave a name. Other devices reach it as `home-server` (or whatever you chose). Left empty, it keeps the computer's own name.
   ```bash
   sudo tailscale set --hostname=home-server
   ```

4. **Turns on Tailscale SSH**, if you asked for it (Linux only). You can then log in from any device on your tailnet with `ssh you@home-server`, without SSH keys or an open port 22. Tailscale checks who you are, and your tailnet's access controls (https://login.tailscale.com/admin/acls) decide who may log in.
   ```bash
   sudo tailscale set --ssh
   ```

5. **Signs the computer in.** Open the link it prints and sign in:
   ```bash
   sudo tailscale up
   ```

To add your phone and other computers, install Tailscale on them from https://tailscale.com/download (or run this template there) and sign in with the same account.

### Uninstalling

`codify uninstall @codify/tailscale` signs the computer out, which expires its key, then removes Tailscale. On a Mac the app is deleted, and the network extension unloads at the next restart. On Linux the service is stopped and the package and Tailscale's repository are removed, while `/var/lib/tailscale` stays. The computer stays listed in the Tailscale admin console until you remove it there. If you're connected to this computer over Tailscale while you uninstall, that connection drops.
