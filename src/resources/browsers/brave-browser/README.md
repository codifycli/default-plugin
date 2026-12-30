# brave-browser

[Brave](https://brave.com) is a web browser based on Chromium, the open source base of Google Chrome. It blocks ads and trackers by default and supports Chrome extensions. It's popular with people who want to browse with fewer ads without installing an ad blocker.

This resource installs Brave on macOS, Windows and Linux.

## How it works

Codify installs the `brave-browser` Homebrew cask on macOS. From then on, Brave self-updates.

Codify follows [Brave's install instructions](https://brave.com/linux/) for x86_64 and ARM64 machines on Linux:

- Debian, Ubuntu and their derivatives: Codify adds Brave's apt repository (`/etc/apt/sources.list.d/brave-browser-release.sources`) and its key (`/usr/share/keyrings/brave-browser-archive-keyring.gpg`), then installs `brave-browser` with apt. If one of your apt sources already points at Brave's repository, Codify uses it.
- Fedora, RHEL and CentOS: Codify writes Brave's repository to `/etc/yum.repos.d/brave-browser.repo` and installs `brave-browser` with dnf.
- Arch and its derivatives: Brave is only in the AUR, which Codify doesn't install from. It downloads Brave's .deb, checks its SHA-256 against the repository index and unpacks it into `/opt/brave.com/brave`, like the AUR's `brave-bin` does. It also installs the libraries Brave needs with pacman and links its icons into the icon theme. pacman doesn't know about these files, so a system update doesn't update Brave.

Checks for `brave-browser`, `brave-browser-stable` and `brave` commands on Linux, and `Brave Browser.app` in `/Applications` or `~/Applications` on macOS.

On Windows, Codify installs it with winget (`Brave.Brave`) and looks for `BraveSoftware\Brave-Browser\Application\brave.exe` in `Program Files`, `Program Files (x86)` or `%LOCALAPPDATA%`.

```json
{ "type": "brave-browser" }
```

## Destroying

Codify uninstalls the cask on macOS, or deletes `Brave Browser.app` if you installed Brave from their .dmg. Your profile in `~/Library/Application Support/BraveSoftware` remains.

On Debian and Fedora, it removes the package and Brave's repository and key. On Arch, it deletes the files it unpacked (see `/var/lib/codify/browsers/brave-browser.files`), or removes the AUR `brave-bin` package if Brave was installed that way. If Brave was installed as a snap, it stays. `~/.config/BraveSoftware` stays.

On Windows, Codify runs `winget uninstall Brave.Brave`. Your profile in `%LOCALAPPDATA%\BraveSoftware` stays.

## Notes

- On Windows with WSL, a resource without a target that also runs on Linux goes to WSL. Add `"target": "windows"` to install Brave on Windows itself.
- Installing on Linux needs sudo.
- To update Brave on Arch, destroy it and apply again, or install `brave-bin` with the [aur](https://codifycli.com/resources/aur) resource instead.
