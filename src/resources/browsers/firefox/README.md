# firefox

[Firefox](https://www.mozilla.org/firefox) is a web browser developed by the non-profit Mozilla. As the main non-Chromium browser, it is used by web developers to test their sites in a second engine (Gecko). Firefox is the default browser on many Linux distributions.

This resource installs Firefox on macOS and Linux.

## How it works

Codify installs the `firefox` Homebrew cask on macOS. From that point on, Firefox keeps itself updated.

On Linux:

- Debian, Ubuntu and their derivatives: Codify adds Mozilla's apt repository, the one [Mozilla recommends](https://support.mozilla.org/kb/install-firefox-linux), and installs the `firefox` package from it. It writes `/etc/apt/sources.list.d/mozilla.sources`, the key `/etc/apt/keyrings/packages.mozilla.org.asc`, and `/etc/apt/preferences.d/mozilla`, which makes apt prefer Mozilla's packages. Without that file, Ubuntu's `firefox` package would install the snap. If one of your apt sources already points at packages.mozilla.org, Codify uses it.
- Fedora, RHEL and CentOS: the distribution's `firefox` package, with dnf.
- Arch and its derivatives: Arch's `firefox` package, with pacman.

Codify checks for `Firefox.app` in `/Applications` or `~/Applications` on macOS and for the `firefox` command on Linux. On a fresh Ubuntu desktop, Firefox is a snap with a `firefox` command, so the resource finds it and installs nothing. `firefox-esr` from Debian does not count.

```json
{ "type": "firefox" }
```

## Destroying

Codify uninstalls the cask on macOS, or deletes `Firefox.app` if you installed from Mozilla's .dmg. Your profile at `~/Library/Application Support/Firefox` is kept.

On Linux, Codify removes the `firefox` package. On Debian and Ubuntu, it removes Mozilla's repository, key and pinning file. A snap Firefox is kept, so remove it with `sudo snap remove firefox`. Your profile in `~/.mozilla/firefox` remains.

## Notes

- Installing on Linux needs sudo.
- Fedora Workstation already comes with Firefox, so there is usually nothing to install.
