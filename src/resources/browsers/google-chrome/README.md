# google-chrome

[Google Chrome](https://www.google.com/chrome) is Google's web browser, the most used browser in the world. Web developers keep it around for its developer tools (Ctrl+Shift+I, or Cmd+Option+I on a Mac) and because it is what most visitors to their sites use. It signs in to a Google account to sync bookmarks, passwords and extensions.

This resource installs Chrome on macOS, Windows and Linux.

## How it works

Codify installs the `google-chrome` Homebrew cask on macOS. After that, Chrome updates itself.

Codify installs Google's own package on Linux for x86_64 and ARM64 machines:

- Debian, Ubuntu and their derivatives: Codify downloads the newest `google-chrome-stable` .deb from Google's apt repository and installs it with apt. The package's install script adds that repository (`/etc/apt/sources.list.d/google-chrome.sources`) and Google's signing key, so `apt upgrade` updates Chrome.
- Fedora, RHEL and CentOS: Codify writes Google's repository to `/etc/yum.repos.d/google-chrome.repo` and installs `google-chrome-stable` with dnf, which asks to import Google's key the first time.
- Arch and its derivatives: Chrome is only in the AUR, which Codify doesn't install from. It downloads Google's .deb instead, checks its SHA-256 against the repository index and unpacks it into `/opt/google/chrome`, like the AUR package does. It also installs the libraries Chrome needs with pacman and links Chrome's icons into the icon theme. pacman doesn't know about these files, so a system update doesn't update Chrome.

Codify checks for Chrome using the `google-chrome-stable` and `google-chrome` commands on Linux, and `Google Chrome.app` in `/Applications` or `~/Applications` on macOS. This includes any Chrome you installed yourself.

On Windows, Codify installs it with winget (`Google.Chrome`) and looks for `Google\Chrome\Application\chrome.exe` in `Program Files`, `Program Files (x86)` or `%LOCALAPPDATA%`.

```json
{ "type": "google-chrome" }
```

## Destroying

Codify uninstalls the cask on macOS, or deletes `Google Chrome.app` if you installed it using Google's .dmg. It leaves your profile in `~/Library/Application Support/Google/Chrome`.

For Debian and Fedora, Codify removes the package, Google's repository, and Google's key. For Arch, Codify removes the files it unpacked (using the list it stored in `/var/lib/codify/browsers/google-chrome-stable.files`), or removes the AUR `google-chrome` package (if Chrome was installed from the AUR). `~/.config/google-chrome` is left alone.

On Windows, Codify runs `winget uninstall Google.Chrome`. Your profile in `%LOCALAPPDATA%\Google\Chrome\User Data` stays.

## Notes

- On Windows with WSL, a resource without a target that also runs on Linux goes to WSL. Add `"target": "windows"` to install Chrome on Windows itself.
- Installing on Linux needs sudo.
- Chrome isn't made for 32-bit or ARMv7 Linux. The apply stops with an error there.
- To update Chrome on Arch, destroy it and apply again, or install the AUR package with the [aur](https://codifycli.com/resources/aur) resource instead.
- The open source Chromium is a different browser and isn't installed by this resource.
