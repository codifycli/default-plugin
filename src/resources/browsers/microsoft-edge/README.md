# microsoft-edge

[Microsoft Edge](https://www.microsoft.com/edge) is a web browser built on Chromium (like Google Chrome) and made by Microsoft. It's the default browser on Windows, where web developers test their sites, and it signs in to Microsoft work and school accounts.

Install Edge on macOS and Linux.

## How it works

Codify installs the `microsoft-edge` Homebrew cask on macOS. From that point on, Edge updates itself.

Codify installs Microsoft's own package on Linux. Microsoft only builds Edge for x86_64 Linux, so the apply fails with an error on an ARM machine.

- Debian, Ubuntu and their derivatives: Codify downloads the newest `microsoft-edge-stable` .deb from Microsoft's apt repository and installs it with apt. The package's install script adds the repository (`/etc/apt/sources.list.d/microsoft-edge.sources`) and Microsoft's key, so `apt upgrade` updates Edge.
- Fedora, RHEL and CentOS: Codify writes Microsoft's repository to `/etc/yum.repos.d/microsoft-edge.repo` and installs `microsoft-edge-stable` with dnf.
- Arch and its derivatives: Edge is only in the AUR, which Codify doesn't install from. It downloads Microsoft's .deb, checks its SHA-256 against the repository index and unpacks it into `/opt/microsoft/msedge`. It also installs the libraries Edge needs with pacman and links its icons into the icon theme. pacman doesn't know about these files, so a system update doesn't update Edge.

Codify checks for `microsoft-edge-stable` and `microsoft-edge` commands on Linux, and `Microsoft Edge.app` in `/Applications` or `~/Applications` on macOS.

```json
{ "type": "microsoft-edge" }
```

## Destroying

Codify will uninstall the cask on macOS, or delete `Microsoft Edge.app` if you installed it yourself. The profile in `~/Library/Application Support/Microsoft Edge` will remain.

On Debian and Fedora, the package is removed along with Microsoft's Edge repository and key. On Arch, Codify removes the AUR `microsoft-edge-stable-bin` package if Edge was installed that way, or deletes the files it unpacked (listed in `/var/lib/codify/browsers/microsoft-edge-stable.files`). `~/.config/microsoft-edge` remains.

## Notes

- Installing on Linux needs sudo.
- To update Edge on Arch, destroy it and apply again, or install `microsoft-edge-stable-bin` with the [aur](https://codifycli.com/resources/aur) resource instead.
