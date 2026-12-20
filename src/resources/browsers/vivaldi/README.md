# vivaldi

[Vivaldi](https://vivaldi.com) is a web browser built on Chromium, made by a team that includes the founders of Opera. It is known for how much of it you can rearrange: tab stacks and tiling, side panels, keyboard shortcuts and mouse gestures. It also has a mail client, calendar and feed reader built in.

This resource installs Vivaldi on macOS, Windows and Linux.

## How it works

On macOS, Codify installs the `vivaldi` Homebrew cask. Vivaldi updates itself from then on.

On Linux:

- Debian, Ubuntu and their derivatives: Codify downloads the newest `vivaldi-stable` .deb from Vivaldi's apt repository and installs it with apt. The package's install script adds the repository and Vivaldi's key, so `apt upgrade` updates it. x86_64 and ARM64 are supported.
- Fedora, RHEL and CentOS: Codify writes Vivaldi's repository to `/etc/yum.repos.d/vivaldi.repo` and installs `vivaldi-stable` with dnf.
- Arch and its derivatives: Arch's own `vivaldi` package, with pacman.

Codify checks for the `vivaldi-stable` and `vivaldi` commands on Linux, and `Vivaldi.app` in `/Applications` or `~/Applications` on macOS.

On Windows, Codify installs it with winget (`Vivaldi.Vivaldi`) and looks for `Vivaldi\Application\vivaldi.exe` in `%LOCALAPPDATA%` or `Program Files`.

```json
{ "type": "vivaldi" }
```

## Destroying

On macOS, Codify uninstalls the cask, or deletes `Vivaldi.app` when you installed it yourself. Your profile in `~/Library/Application Support/Vivaldi` stays.

On Linux, the package is removed, and on Debian and Fedora, Vivaldi's repository and key too. `~/.config/vivaldi` stays.

On Windows, Codify runs `winget uninstall Vivaldi.Vivaldi`. Your profile in `%LOCALAPPDATA%\Vivaldi\User Data` stays.

## Notes

- On Windows with WSL, a resource without a target that also runs on Linux goes to WSL. Add `"target": "windows"` to install Vivaldi on Windows itself.
- Installing on Linux needs sudo.
