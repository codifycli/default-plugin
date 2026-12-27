# flatpak

[Flatpak](https://flatpak.org) is a way to install desktop apps on Linux. It packages apps with their libraries and sandboxes them, so a single package works across Ubuntu, Fedora, Debian, Arch and the rest. Most apps are distributed through [Flathub](https://flathub.org), the main Flatpak app store, which carries Firefox, Spotify, Discord, GIMP, Steam, OBS and thousands more.

This resource installs the apps you list. If Flatpak is not installed on the machine, Codify installs it via your distribution's package manager and adds the Flathub remote the first time an app requires it (Ubuntu and Debian do not add it for you).

## How it works

Apps are listed by their application id, which can be found on the app's Flathub page or by running `flatpak search <name>`:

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

Apps come from Flathub unless you give an object with a `remote` key. Other remotes should be declared in `remotes` with the `.flatpakrepo` file their project publishes. Codify identifies remotes by name, so if you change the URL of a remote it won't be re-added.

Apps are installed system wide (`flatpak --system`) by default, which requires your password. Set `"user": true` to install apps into your home folder instead, without a password and visible only to your account. These are two separate installations, and Codify only looks at the one you choose.

Only the apps on your list are considered. Apps you installed yourself with `flatpak install` aren't touched, and neither is an app you remove from the list. To uninstall an app, use `codify uninstall flatpak` or `flatpak uninstall <app id>`.

## Destroying

`codify destroy flatpak` prompts which of the listed apps to uninstall. It does not uninstall Flatpak itself, since Fedora, Linux Mint, Pop!_OS and others ship with Flatpak and use it in their software centers. It also does not uninstall remotes.

## Notes

- Right after Flatpak is installed for the first time, log out and back in so new apps appear in your app menu. You can always start one with `flatpak run <app id>`.
- `flatpak update` updates every app. Codify doesn't update apps that are already installed.
- [snap](https://codifycli.com/resources/snap) is the other cross-distribution app format, and many apps are on both.
