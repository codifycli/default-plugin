Put this computer on your private network, so you can access it from your laptop or phone wherever you are. For example, you can SSH into a home server from a café, or reach a dev server on your desktop from another room. You don't need to open ports on your router. The template installs Tailscale and signs this computer in, giving it a name. On Linux, it can also allow your other devices to SSH in through Tailscale.

It will ask you for a name for this computer on your network, and whether to enable Tailscale SSH (Linux only).

### Before you apply

To use Tailscale, you need a Tailscale account. You can create one for free when you first sign in with Google, Microsoft, GitHub or Apple. When you run the apply, Tailscale prints a link you can open on any device to sign in. The private network created with your account is called a tailnet. When you sign in with the same account on other devices, they join your tailnet.

### What it does

1. **Install Tailscale.**
   - On a Mac, the template installs Tailscale's standalone app (the version Tailscale recommends, also on https://tailscale.com/download/mac) into `/Applications`. The first time the app opens, macOS asks you to allow a VPN configuration and Tailscale's network extension. Codify opens the app and waits while you click Allow.
   - On Linux, the template runs Tailscale's install script, which adds Tailscale's package repository so updates come with your normal system updates, and starts the background service:
     ```bash
     curl -fsSL https://tailscale.com/install.sh | sh
     sudo systemctl enable --now tailscaled
     ```
     The script is downloaded from tailscale.com and run as root, like any `curl | sh` installer.

2. **Use `tailscale` without sudo** (Linux). Your user becomes Tailscale's operator, so `tailscale status`, `up` and `down` work without typing your password.
   ```bash
   sudo tailscale set --operator=$USER
   ```

3. **Name the computer**, if you gave a name. Other devices reach it as `home-server` (or whatever you chose). If you leave the name empty, the computer keeps its own name.
   ```bash
   sudo tailscale set --hostname=home-server
   ```

4. **Turn on Tailscale SSH**, if you asked for it (Linux only). You can then log in from any device on your tailnet with `ssh you@home-server`, without SSH keys or an open port 22. Tailscale checks who you are, and your tailnet's access controls (https://login.tailscale.com/admin/acls) decide who may log in.
   ```bash
   sudo tailscale set --ssh
   ```

5. **Sign the computer in.** Open the link it prints and sign in:
   ```bash
   sudo tailscale up
   ```

Install Tailscale on your phone and other computers from https://tailscale.com/download (or run this template there) and sign in with the same account.

### Uninstalling

Running `codify uninstall @codify/tailscale` signs the computer out, expiring its key, then removes Tailscale. On a Mac, this deletes the app, and the network extension will unload at the next restart. On Linux, this stops the service, removes the package, and removes Tailscale's repository. It does not remove `/var/lib/tailscale`. The computer remains listed in the Tailscale admin console until you remove it there. If you are connected to this computer over Tailscale while uninstalling, that connection will drop.
