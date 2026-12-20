# microsoft-edge

[Microsoft Edge](https://www.microsoft.com/edge) is Microsoft's web browser, built on Chromium like Google Chrome. It is the default browser on Windows, so web developers test their sites in it, and it signs in to Microsoft work and school accounts.

This resource installs Edge on macOS, Windows and Linux.

## How it works

On macOS, Codify installs the `microsoft-edge` Homebrew cask. Edge updates itself from then on.

On Linux, Codify installs Microsoft's own package. Microsoft only builds Edge for x86_64 Linux, so on an ARM machine the apply stops with an error.

- Debian, Ubuntu and their derivatives: Codify downloads the newest `microsoft-edge-stable` .deb from Microsoft's apt repository and installs it with apt. The package's install script adds the repository (`/etc/apt/sources.list.d/microsoft-edge.sources`) and Microsoft's key, so `apt upgrade` updates Edge.
- Fedora, RHEL and CentOS: Codify writes Microsoft's repository to `/etc/yum.repos.d/microsoft-edge.repo` and installs `microsoft-edge-stable` with dnf.
- Arch and its derivatives: Edge is only in the AUR, which Codify doesn't install from. It downloads Microsoft's .deb, checks its SHA-256 against the repository index and unpacks it into `/opt/microsoft/msedge`. It also installs the libraries Edge needs with pacman and links its icons into the icon theme. pacman doesn't know about these files, so a system update doesn't update Edge.

Codify checks for the `microsoft-edge-stable` and `microsoft-edge` commands on Linux, and `Microsoft Edge.app` in `/Applications` or `~/Applications` on macOS.

On Windows, Edge is preinstalled, so the resource searches for it at `Microsoft\Edge\Application\msedge.exe` in either `Program Files (x86)` or `Program Files` and does not install anything. If it is not found, Codify installs it with winget (`Microsoft.Edge`).

```json
{ "type": "microsoft-edge" }
```

## Destroying

On macOS, Codify uninstalls the cask, or deletes `Microsoft Edge.app` when you installed it yourself. Your profile in `~/Library/Application Support/Microsoft Edge` stays.

On Debian and Fedora, the package is removed along with Microsoft's Edge repository and key. On Arch, Codify deletes the files it unpacked (listed in `/var/lib/codify/browsers/microsoft-edge-stable.files`), or removes the AUR `microsoft-edge-stable-bin` package if that's how Edge got there. `~/.config/microsoft-edge` stays.

On Windows, Edge is part of the system and can't be uninstalled, so destroying it stops with an error that says so. Take it out of your config instead.

## Notes

- On Windows with WSL, a resource without a target that also runs on Linux goes to WSL. Add `"target": "windows"` to install Edge on Windows itself.
- Installing on Linux needs sudo.
- To update Edge on Arch, destroy it and apply again, or install `microsoft-edge-stable-bin` with the [aur](https://codifycli.com/resources/aur) resource instead.
