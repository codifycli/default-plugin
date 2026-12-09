# linux-settings

GNOME is the desktop you get by default on Ubuntu, Fedora, Debian and Pop!_OS. It keeps its preferences in a settings database you can change from the terminal with `gsettings`: dark mode, pointer speed, key repeat, the top bar clock and so on. Setting them again by hand on every new machine gets old fast.

This resource sets the GNOME preferences people change first, so a fresh install feels like your last one. It is the Linux counterpart of [macos-settings](https://codifycli.com/resources/macos-settings).

## How it works

Declare only the settings you care about. Everything else keeps its current value:

```json
[
  {
    "type": "linux-settings",
    "os": ["linux"],
    "appearance": "dark",
    "keyboard": { "repeatDelay": 250, "repeatInterval": 20 },
    "touchpad": { "tapToClick": true, "naturalScrolling": true },
    "interface": { "clockFormat": "24h", "showBatteryPercentage": true },
    "dock": { "position": "bottom", "iconSize": 36, "autohide": true }
  }
]
```

The available settings are:

- `appearance`: `light` or `dark`
- `mouse`: `naturalScrolling`, `acceleration`, `speed`
- `touchpad`: `naturalScrolling`, `speed`, `tapToClick`, `disableWhileTyping`
- `keyboard`: `repeat`, `repeatDelay`, `repeatInterval`
- `interface`: `clockFormat`, `showSeconds`, `showWeekday`, `showBatteryPercentage`, `hotCorners`
- `dock`: `position`, `iconSize`, `autohide`, `showTrash`

Codify runs `gsettings set` for each value, and every change shows up right away.

`appearance` sets GNOME's color scheme (the Style switch in Settings > Appearance). Older GTK 3 apps don't read that switch, so Codify also moves the GTK theme to its dark or light variant when one is installed: `Yaru` becomes `Yaru-dark` on Ubuntu, `Adwaita` becomes `Adwaita-dark` when gnome-themes-extra is installed. Themes without a dark variant are left alone.

Destroying the resource resets the declared keys to GNOME's defaults (and `appearance` to light).

## Notes

- Run Codify from a terminal inside your GNOME session. Over SSH or in a headless VM there is no session for gsettings to save to, and Codify stops with an error instead of pretending it worked.
- Other desktops (KDE Plasma, Cinnamon, Xfce) keep their settings elsewhere. Codify warns when the current desktop isn't GNOME, and most settings won't do anything there.
- `dock` needs Ubuntu Dock or the Dash to Dock extension. Ubuntu ships Ubuntu Dock; plain GNOME on Fedora has no dock settings, so applying them fails with a message saying so.
- GNOME has no automatic light and dark switching, so `appearance` has no `auto` option on Linux.
- Speeds go from -1 to 1, with 0 as the default. `keyboard.repeatDelay` and `keyboard.repeatInterval` are in milliseconds, and lower values repeat sooner and faster.
