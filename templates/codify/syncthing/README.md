Syncthing keeps a folder the same on several of your computers. Change a file on your laptop and the copy on your desktop changes too. The files go straight from one device to the other, encrypted, with no cloud service or account in between. It's free and open source, and it runs in the background.

Each device has a long ID, and two devices only sync once both have added each other's ID. That's why you apply this template once per device. It first asks whether Syncthing already runs on another device. On your first device, answer No and it just installs Syncthing. On the next one, answer Yes and it also asks for the first device's ID, a name for it, and whether to share a folder (`~/Sync` by default, with the folder ID `default`).

### What it does

1. **Installs Syncthing.** On a Mac it comes from Homebrew. On Debian and Ubuntu, Codify adds Syncthing's own apt repository and installs it from there. Fedora uses its own `syncthing` package.
   ```bash
   brew install syncthing   # macOS
   ```
   ```bash
   sudo curl -o /etc/apt/keyrings/syncthing-archive-keyring.gpg https://syncthing.net/release-key.gpg
   echo "deb [signed-by=/etc/apt/keyrings/syncthing-archive-keyring.gpg] https://apt.syncthing.net/ syncthing stable" | sudo tee /etc/apt/sources.list.d/syncthing.list
   sudo apt-get update && sudo apt-get install -y syncthing
   ```

2. **Starts it at login** as a background service, and turns off the setting that opens a browser tab every time it starts. Its web page stays at http://127.0.0.1:8384 for when you want it.
   ```bash
   brew services start syncthing                # macOS
   systemctl --user enable --now syncthing      # Linux
   syncthing cli config options start-browser set false
   ```

3. **Adds your other device**, if you answered Yes. Get its ID on that device from Syncthing's web page under **Actions › Show ID**.
   ```bash
   syncthing cli config devices add --device-id XXXXXXX-XXXXXXX-... --name "My other device"
   ```

4. **Shares the folder with it**, if you said yes to that too. Use the same folder ID on both devices, since that's how Syncthing knows they're the same folder. `default` is the ID of the `~/Sync` folder Syncthing makes on its own.
   ```bash
   syncthing cli config folders add --id default --path ~/Sync
   syncthing cli config folders default devices add --device-id XXXXXXX-XXXXXXX-...
   ```
   Whether or not you shared a folder, the other device has to agree before anything syncs. Open http://127.0.0.1:8384 there and within a minute or so it asks whether to add this device. Click **Add Device**, then accept the folder if you shared one.

### Uninstalling

`codify uninstall @codify/syncthing` removes the shared folder and the other device from Syncthing, stops the service and uninstalls Syncthing (on Debian and Ubuntu it also removes Syncthing's apt repository). The files in your synced folder stay on disk, and so do the copies on your other devices.
