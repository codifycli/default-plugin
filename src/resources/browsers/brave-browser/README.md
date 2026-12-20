# brave-browser

[Brave](https://brave.com) is a web browser built on Chromium, the open source base of Google Chrome. It blocks ads and trackers by default and runs Chrome extensions. People pick it to browse with fewer ads without setting up an ad blocker.

This resource installs Brave on macOS, Windows and Linux.

## How it works

On macOS, Codify installs the `brave-browser` Homebrew cask. Brave updates itself from then on.

On Linux, Codify follows [Brave's install instructions](https://brave.com/linux/), for x86_64 and ARM64 machines:

- Debian, Ubuntu and their derivatives: Codify adds Brave's apt repository (`/etc/apt/sources.list.d/brave-browser-release.sources`) and its key (`/usr/share/keyrings/brave-browser-archive-keyring.gpg`), then installs `brave-browser` with apt. If one of your apt sources already points at Brave's repository, Codify uses it.
- Fedora, RHEL and CentOS: Codify writes Brave's repository to `/etc/yum.repos.d/brave-browser.repo` and installs `brave-browser` with dnf.
- Arch and its derivatives: Brave is only in the AUR, which Codify doesn't install from. It downloads Brave's .deb, checks its SHA-256 against the repository index and unpacks it into `/opt/brave.com/brave`, like the AUR's `brave-bin` does. It also installs the libraries Brave needs with pacman and links its icons into the icon theme. pacman doesn't know about these files, so a system update doesn't update Brave.

Codify checks for the `brave-browser`, `brave-browser-stable` and `brave` commands on Linux, and `Brave Browser.app` in `/Applications` or `~/Applications` on macOS.

On Windows, Codify installs it with winget (`Brave.Brave`) and looks for `BraveSoftware\Brave-Browser\Application\brave.exe` in `Program Files`, `Program Files (x86)` or `%LOCALAPPDATA%`.

```json
{ "type": "brave-browser" }
```

## Destroying

On macOS, Codify uninstalls the cask, or deletes `Brave Browser.app` when you installed it from Brave's .dmg. Your profile in `~/Library/Application Support/BraveSoftware` stays.

On Debian and Fedora, the package is removed along with Brave's repository and key. On Arch, Codify deletes the files it unpacked (listed in `/var/lib/codify/browsers/brave-browser.files`), or removes the AUR `brave-bin` package if that's how Brave got there. A Brave snap stays. `~/.config/BraveSoftware` stays.

On Windows, Codify runs `winget uninstall Brave.Brave`. Your profile in `%LOCALAPPDATA%\BraveSoftware` stays.

## Notes

- On Windows with WSL, a resource without a target that also runs on Linux goes to WSL. Add `"target": "windows"` to install Brave on Windows itself.
- Installing on Linux needs sudo.
- To update Brave on Arch, destroy it and apply again, or install `brave-bin` with the [aur](https://codifycli.com/resources/aur) resource instead.
