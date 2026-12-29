Syncthing keeps a folder identical across several of your computers. If you edit a file on your laptop, it will be updated on your desktop. Syncthing transfers files directly from one device to the other, encrypted. No cloud service or account is needed. Syncthing is free and open source, and it runs in the background.

Each device has a long ID, and devices only sync when each has been configured with the other device's ID. This template is applied once per device, asking first if Syncthing is already running on another device. If you answer No, it just installs Syncthing on the first device. If you answer Yes, it will also ask for the ID of the first device, a name for it, and if you want to share a folder (default `~/Sync` with folder ID `default`).

### What it does

1. **Install Syncthing.** On a Mac it comes from Homebrew. On Debian and Ubuntu, Codify adds Syncthing's own apt repository and installs it from there. Fedora uses its own `syncthing` package.
   ```bash
   brew install syncthing   # macOS
   ```
   ```bash
   sudo curl -o /etc/apt/keyrings/syncthing-archive-keyring.gpg https://syncthing.net/release-key.gpg
   echo "deb [signed-by=/etc/apt/keyrings/syncthing-archive-keyring.gpg] https://apt.syncthing.net/ syncthing stable" | sudo tee /etc/apt/sources.list.d/syncthing.list
   sudo apt-get update && sudo apt-get install -y syncthing
   ```

2. **Start it at login** as a background service. This also turns off the setting that opens a browser tab every time it starts. Its web page stays at http://127.0.0.1:8384 for when you want it.
   ```bash
   brew services start syncthing                # macOS
   systemctl --user enable --now syncthing      # Linux
   syncthing cli config options start-browser set false
   ```

3. **Add your other device**, if you answered Yes. You can get its ID on that device from Syncthing's web page under **Actions › Show ID**.
   ```bash
   syncthing cli config devices add --device-id XXXXXXX-XXXXXXX-... --name "My other device"
   ```

4. **Share the folder with it**, if you said yes to that too. Use the same folder ID on both devices, since that's how Syncthing knows they're the same folder. `default` is the ID of the `~/Sync` folder Syncthing makes on its own.
   ```bash
   syncthing cli config folders add --id default --path ~/Sync
   syncthing cli config folders default devices add --device-id XXXXXXX-XXXXXXX-...
   ```
   Whether or not you shared a folder, the other device has to agree before anything syncs. Open http://127.0.0.1:8384 there and within a minute or so it asks whether to add this device. Click **Add Device**, then accept the folder if you shared one.

### Uninstalling

`codify uninstall @codify/syncthing` removes the shared folder and the other device from Syncthing, stops the service and uninstalls Syncthing (also removing Syncthing's apt repository on Debian and Ubuntu). Your synced folder's files will remain on disk, as will the copies on your other devices.
