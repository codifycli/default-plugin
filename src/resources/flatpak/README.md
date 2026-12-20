# flatpak

[Flatpak](https://flatpak.org) is a way to install desktop apps on Linux. Each app ships with the libraries it needs and runs in a sandbox, so the same package works on Ubuntu, Fedora, Debian, Arch and the rest. Most apps come from [Flathub](https://flathub.org), the main Flatpak app store: Firefox, Spotify, Discord, GIMP, Steam, OBS and thousands more.

This resource installs the apps you list. If Flatpak isn't on the machine, Codify installs it with your distribution's package manager, and it adds the Flathub remote the first time an app needs it (Ubuntu and Debian don't add it for you).

## How it works

List apps by their application id. You'll find it on each app's Flathub page, or with `flatpak search <name>`:

```json
[
  {
    "type": "flatpak",
    "install": [
      "org.mozilla.firefox",
      "com.spotify.Client",
      { "id": "org.gnome.Epiphany.Devel", "remote": "gnome-nightly" }
    ],
    "remotes": [
      { "name": "gnome-nightly", "url": "https://nightly.gnome.org/gnome-nightly.flatpakrepo" }
    ]
  }
]
```

Apps come from Flathub unless you give an object with a `remote`. Remotes other than Flathub go in `remotes`, with the `.flatpakrepo` file their project publishes. Codify matches remotes by name, so changing a remote's URL later doesn't re-add it.

By default apps are installed system wide (`flatpak --system`), which needs your password. Set `"user": true` to install them into your home folder instead: no password, and only your account sees them. The two installations are separate, so Codify only looks at the one you picked.

Codify only looks at the apps on your list: apps you installed yourself with `flatpak install` are left alone, and so is an app you take off the list. To remove one, use `codify uninstall flatpak` or `flatpak uninstall <app id>`.

## Destroying

`codify destroy flatpak` asks which of the listed apps to uninstall. Flatpak itself stays installed: Fedora, Linux Mint, Pop!_OS and others ship it, and their software centers depend on it. Remotes stay too.

## Notes

- Right after Flatpak is installed for the first time, log out and back in so new apps appear in your app menu. You can always start one with `flatpak run <app id>`.
- `flatpak update` updates every app. Codify doesn't update apps that are already installed.
- [snap](https://codifycli.com/resources/snap) is the other cross-distribution app format, and many apps are on both.
