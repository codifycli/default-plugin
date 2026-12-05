# macports

[MacPorts](https://www.macports.org) is a package manager for macOS that installs open source software into `/opt/local`. It's an older alternative to [Homebrew](https://codifycli.com/resources/homebrew).

This resource installs MacPorts and the ports you list. macOS only.

## How it works

If `port` isn't on your PATH, Codify downloads the MacPorts installer package for your version of macOS and installs it. Ports are then installed with `port install`. Each entry is a port name, or an object with a `name` and a `version` to pin one:

```json
[
  {
    "type": "macports",
    "install": [
      "git",
      { "name": "ffmpeg", "version": "4.4.6" }
    ]
  }
]
```

Removing a port from the list uninstalls it on the next apply. Ports you never listed stay installed.

## Destroying

`codify destroy macports` asks which ports to uninstall, or whether to remove MacPorts itself. Removing MacPorts uninstalls every port, deletes the `macports` user and group, and removes the MacPorts directories under `/opt/local` and `/Applications/MacPorts`.

## Notes

- Installing MacPorts and ports needs administrator rights. Expect a password prompt.
- MacPorts needs the Xcode Command Line Tools. Codify adds an `xcode-tools` resource to the plan if your config doesn't have one.
- Search for ports at [ports.macports.org](https://ports.macports.org).
