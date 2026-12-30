Obsidian is a note taking app that runs on your own computer. You pick a folder, which Obsidian calls a vault, and each note is a plain Markdown file. Type `[[` and the name of a note to link it to another, and the app will show you how your notes connect. Since they're just files, your notes work without Obsidian, and you're not locked into an account.

If you want the same notes on a second computer, Obsidian sells a sync plan. This template installs Obsidian, opens your notes folder as a vault, and can use Syncthing to sync that folder between your computers for free. It will ask you where to store your notes (default `~/Documents/Notes`, where `~` is your home folder) and whether you want to sync them.

### What it does

1. **Installs Obsidian.** On a Mac it's the `obsidian` Homebrew cask. On Ubuntu and Debian it's the newest .deb from Obsidian's releases on GitHub, and on Arch the `obsidian` package.
   ```bash
   brew install --cask obsidian                 # macOS
   sudo apt install ./obsidian_1.12.7_amd64.deb # Ubuntu, after downloading the .deb
   ```

2. **Opens your folder as a vault.** The folder is created if it's missing and added to Obsidian's vault list, so the app starts in it the first time you open it. The list is `obsidian.json` in `~/Library/Application Support/obsidian` on a Mac and `~/.config/obsidian` on Linux, and the entry looks like this:
   ```json
   { "vaults": { "3f2a9c1e7b6d4e05": { "path": "/Users/ada/Documents/Notes", "ts": 1767052800000, "open": true } } }
   ```
   Vaults you added yourself stay on the list.

3. **Syncs the vault with Syncthing**, if you asked for it. It does so by running the [Syncthing template](https://codifycli.com/templates/codify/syncthing), using your notes folder as the shared folder, with folder ID `obsidian-vault`. Syncthing copies files straight between your devices, encrypted, with no cloud in between. Run this template on the first computer, and then on the second computer, answering that Syncthing is already running elsewhere and providing the ID of the first computer (Syncthing shows it at http://127.0.0.1:8384 under **Actions › Show ID**). You'll have to accept each computer on the other one before syncing starts.

### Uninstalling

`codify uninstall @codify/obsidian-notes` removes the vault from Obsidian's list and uninstalls Obsidian (and Syncthing, if it set it up). Your notes folder and your notes stay on this computer and on your other computers.
