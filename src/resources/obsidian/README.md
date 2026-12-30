# obsidian

[Obsidian](https://obsidian.md) is a note taking app that keeps your notes as plain Markdown files in a folder on your computer. That folder is called a vault. Because the notes are ordinary files, you can back them up, sync them or open them in any editor, and Obsidian adds links between notes, a graph of how they connect, and a large library of community plugins on top.

This resource installs the Obsidian app on macOS and Linux and can add folders to it as vaults, so the app opens straight into your notes the first time you start it.

## How it works

On macOS, Codify installs the `obsidian` Homebrew cask.

On Linux, it depends on the distribution:

| System | Where Obsidian comes from |
|---|---|
| Debian, Ubuntu and their derivatives | the newest `obsidian_<version>_amd64.deb` from [Obsidian's releases on GitHub](https://github.com/obsidianmd/obsidian-releases/releases), installed with apt |
| Arch and its derivatives | the `obsidian` package from Arch's own repositories |

On Ubuntu that's the same as downloading the .deb and running:

```bash
sudo apt install ./obsidian_1.12.7_amd64.deb
```

Obsidian is found by `Obsidian.app` in `/Applications` or `~/Applications` on macOS and by the `obsidian` command on Linux, so a copy you installed yourself counts.

### Vaults

Obsidian keeps its list of vaults in `obsidian.json`:

- macOS: `~/Library/Application Support/obsidian/obsidian.json`
- Linux: `~/.config/obsidian/obsidian.json` (or under `$XDG_CONFIG_HOME`)

For each folder in `vaults`, Codify creates the folder if it's missing and adds it to that list. When no vault is marked open yet, the new one is, so Obsidian starts in it. Vaults you opened yourself stay on the list, and a folder that's already there isn't added twice.

```json
{
  "type": "obsidian",
  "vaults": ["~/Documents/Notes"]
}
```

Obsidian rewrites `obsidian.json` while it runs, so quit it before you apply a change to `vaults`.

## Destroying

Codify takes the vaults it added off Obsidian's list, then removes the app: the Homebrew cask on macOS (its zap step also deletes Obsidian's settings in `~/Library`), the `obsidian` package on Linux. The vault folders and your notes are never deleted.

## Notes

- Installing on Linux needs sudo.
- Obsidian's .deb is built for x86_64 only. On ARM Linux the apply stops with an error.
- Fedora and RHEL have no Obsidian package: install `md.obsidian.Obsidian` with the [flatpak](https://codifycli.com/resources/flatpak) resource instead.
- To keep a vault the same on two computers without a paid Obsidian Sync plan, share its folder with [syncthing-folder](https://codifycli.com/resources/syncthing-folder).
