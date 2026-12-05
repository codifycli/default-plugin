# snap

Installs [snap](https://snapcraft.io) packages on Linux. If `snapd` isn't installed, Codify installs it first with your distribution's package manager.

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

Removing a snap from the list uninstalls it on the next apply. Snaps installed outside of Codify are left alone.

## Destroying

`codify destroy snap` asks which snaps to remove, or whether to remove `snapd` itself.

## Notes

- Installing snaps needs root. Codify asks for your password when it needs it.
- Browse available snaps at [snapcraft.io/store](https://snapcraft.io/store).
