# zoom

[Zoom](https://zoom.us) is a video meeting app (now part of Zoom Workplace). You can join a meeting in the browser, but the desktop app is what most people use: meeting links open straight in it, and screen sharing, virtual backgrounds and breakout rooms work better there.

This resource installs the Zoom desktop app on macOS and Linux. You sign in, or join a meeting with its link, in the app afterwards.

## How it works

On macOS, Codify installs the `zoom` Homebrew cask. Zoom ships it as an installer package, so macOS asks for your password during the install. Zoom updates itself after that.

On Linux, Codify downloads the newest package from Zoom's own links and installs it with your package manager, which also brings in the libraries Zoom needs:

| System | Package | Installed with |
|---|---|---|
| Debian, Ubuntu and their derivatives | `https://zoom.us/client/latest/zoom_amd64.deb` | apt |
| Fedora, RHEL and CentOS | `https://zoom.us/client/latest/zoom_x86_64.rpm` | dnf |
| Arch and its derivatives | `https://zoom.us/client/latest/zoom_x86_64.pkg.tar.xz` | `pacman -U` |

On Ubuntu that's the same as:

```bash
sudo apt install ./zoom_amd64.deb
```

Zoom is found by `zoom.us.app` in `/Applications` or `~/Applications` on macOS and by the `zoom` command on Linux, so a Zoom you installed yourself counts too.

```json
{ "type": "zoom" }
```

## Destroying

On macOS, Codify uninstalls the cask, and Homebrew's zap step also deletes Zoom's settings in `~/Library`. A `zoom.us.app` that didn't come from Homebrew is deleted from Applications.

On Linux, Codify removes the `zoom` package. `~/.zoom` and `~/.config/zoomus.conf` stay. A Zoom from a snap or a Flatpak is left alone, and Codify tells you where it is.

## Notes

- Installing needs your password: sudo on Linux, and the macOS installer package.
- Zoom's Linux packages are for x86_64 computers. On ARM Linux the apply stops with an error.
- On Linux the apply doesn't update Zoom once it's installed. To get a newer one, destroy it and apply again.
- For team chat, [slack](https://codifycli.com/resources/slack) installs the Slack app the same way.
