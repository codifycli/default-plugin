# firefox

[Firefox](https://www.mozilla.org/firefox) is the web browser made by Mozilla, a non-profit. It is the main browser that isn't built on Google's Chromium, so web developers use it to check their sites in a second engine (Gecko). It is the default browser on many Linux distributions.

This resource installs Firefox on macOS, Windows and Linux.

## How it works

On macOS, Codify installs the `firefox` Homebrew cask. Firefox updates itself from then on.

On Linux:

- Debian, Ubuntu and their derivatives: Codify adds Mozilla's apt repository, the one [Mozilla recommends](https://support.mozilla.org/kb/install-firefox-linux), and installs the `firefox` package from it. It writes `/etc/apt/sources.list.d/mozilla.sources`, the key `/etc/apt/keyrings/packages.mozilla.org.asc`, and `/etc/apt/preferences.d/mozilla`, which makes apt prefer Mozilla's packages. Without that file, Ubuntu's `firefox` package would install the snap. If one of your apt sources already points at packages.mozilla.org, Codify uses it.
- Fedora, RHEL and CentOS: the distribution's `firefox` package, with dnf.
- Arch and its derivatives: Arch's `firefox` package, with pacman.

Codify checks for the `firefox` command on Linux, and `Firefox.app` in `/Applications` or `~/Applications` on macOS. Ubuntu ships Firefox as a snap with a `firefox` command, so on a fresh Ubuntu desktop the resource finds it and installs nothing. Debian's `firefox-esr` doesn't count.

On Windows, Codify installs it with winget (`Mozilla.Firefox`) and looks for `Mozilla Firefox\firefox.exe` in `Program Files`, `Program Files (x86)` or `%LOCALAPPDATA%`.

```json
{ "type": "firefox" }
```

## Destroying

On macOS, Codify uninstalls the cask, or deletes `Firefox.app` when you installed it from Mozilla's .dmg. Your profile in `~/Library/Application Support/Firefox` stays.

On Linux, Codify removes the `firefox` package, and on Debian and Ubuntu, Mozilla's repository, key and pinning file. A snap Firefox stays: remove it with `sudo snap remove firefox`. Your profile in `~/.mozilla/firefox` stays.

On Windows, Codify runs `winget uninstall Mozilla.Firefox`. Your profile in `%APPDATA%\Mozilla\Firefox` stays.

## Notes

- On Windows with WSL, a resource without a target that also runs on Linux goes to WSL. Add `"target": "windows"` to install Firefox on Windows itself.
- Installing on Linux needs sudo.
- Fedora Workstation already comes with Firefox, so there is usually nothing to install.
