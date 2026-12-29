# slack

[Slack](https://slack.com) is a chat app for teams. Conversations happen in channels (one per project or topic) and in direct messages, and you can start a voice or video huddle from any of them. Most companies that use it ask new people to install the desktop app on their first day, since it keeps you signed in to several workspaces at once and shows notifications when the browser is closed.

This resource installs the Slack desktop app on macOS and Linux. You sign in to your workspaces in the app afterwards.

## How it works

On macOS, Codify installs the `slack` Homebrew cask. Slack updates itself after that.

On Linux, Codify asks Slack's release service (`https://slack.com/api/desktop.latestRelease`) for the newest package and installs it with your package manager, which also brings in the libraries Slack needs:

- Debian, Ubuntu and their derivatives: the `slack-desktop` .deb, installed with apt. Like installing it by hand:
  ```bash
  sudo apt install ./slack-desktop-4.47.69-amd64.deb
  ```
  The package can add Slack's own update repository in `/etc/apt/sources.list.d/slack.list`. Codify checks that apt can read it right after the install, and removes the file if it can't, because a broken repository makes every later `apt-get update` fail. Without it, apply again to get a newer Slack.
- Fedora, RHEL and CentOS: the `slack` .rpm, installed with dnf.

Slack is found by its app bundle on macOS (`Slack.app` in `/Applications` or `~/Applications`) and by the `slack` command on Linux, so a Slack you installed yourself (a snap or a Flatpak, say) counts too.

```json
{ "type": "slack" }
```

## Destroying

On macOS, Codify uninstalls the cask. Homebrew also deletes Slack's local data in `~/Library` (its zap step), so you sign in again if you install it later. A `Slack.app` that didn't come from Homebrew (the App Store or Slack's website) is deleted from Applications.

On Linux, Codify removes the `slack-desktop` or `slack` package and Slack's apt repository file. `~/.config/Slack` stays. A Slack from a snap, a Flatpak or the AUR is left alone, and Codify tells you where it is.

## Notes

- Installing on Linux needs sudo.
- Slack only builds its Linux app for x86_64 computers. On ARM Linux the apply stops with an error.
- Slack has no package for Arch. Install `slack-desktop` with the [aur](https://codifycli.com/resources/aur) resource, or `com.slack.Slack` with the [flatpak](https://codifycli.com/resources/flatpak) resource.
- Video calls usually go with it: [zoom](https://codifycli.com/resources/zoom) installs the Zoom app the same way.
