# snap

[Snap](https://snapcraft.io) is a packaging system for Linux from Canonical. Snaps bundle an app with everything it needs, so the same package runs on Ubuntu, Fedora, Debian and other distributions.

This resource installs the snaps you list. If `snapd` isn't installed, Codify installs it first with your distribution's package manager.

## How it works

Each entry is a snap name, or an object when you need a channel or classic confinement:

```json
[
  {
    "type": "snap",
    "install": [
      "firefox",
      { "name": "code", "classic": true },
      { "name": "microk8s", "channel": "1.28/stable", "classic": true }
    ]
  }
]
```

`channel` defaults to `stable`. Channels take the form `track/risk`, for example `latest/edge` or `1.28/stable`. `classic` gives the snap full access to the system instead of running it in strict confinement. Only set it for snaps that require it; `snap info <name>` tells you.

Removing a snap from the list uninstalls it on the next apply. Snaps that were never in the list stay.

## Destroying

`codify destroy snap` asks which snaps to remove, or whether to remove `snapd` itself.

## Notes

- Installing snaps needs root. Codify asks for your password when it needs it.
- Browse available snaps at [snapcraft.io/store](https://snapcraft.io/store).
- On Arch, snapd is only in the AUR, which Codify doesn't install from. Install it with an AUR helper (`yay -S snapd`) and enable `snapd.socket` first. For most software, [pacman](https://codifycli.com/resources/pacman) is the more natural fit on Arch.
