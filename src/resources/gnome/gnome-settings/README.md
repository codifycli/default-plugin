# gnome-settings

GNOME is the default desktop environment on Ubuntu, Fedora, Debian and Pop!_OS. It stores its preferences in a settings database, which you can change from the terminal with `gsettings`. You can set things like dark mode, pointer speed, key repeat and the top bar clock. Setting them by hand on every new machine gets tedious.

This resource sets the GNOME preferences people change first, so your new install feels like your last one. It does on GNOME what [macos-settings](https://codifycli.com/resources/macos-settings) does on a Mac.

## How it works

Declare only the settings you want to change. All other settings keep their current values:

```json
[
  {
    "type": "gnome-settings",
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

Codify runs `gsettings set` for each value, so changes are applied immediately.

`appearance` changes GNOME's color scheme (the Style switch in Settings > Appearance). Older GTK 3 apps don't read that switch, so Codify also changes the GTK theme to its dark or light variant when one is installed: `Yaru` to `Yaru-dark` on Ubuntu and `Adwaita` to `Adwaita-dark` if gnome-themes-extra is installed. Themes without a dark variant are left alone.

Destroying the resource resets the declared keys to their GNOME defaults (and `appearance` to light).

## Notes

- Run Codify from a terminal inside your GNOME session. Over SSH or in a headless VM there is no session for gsettings to save to, and Codify stops with an error instead of pretending it worked.
- Other desktops (KDE Plasma, Cinnamon, Xfce) keep their settings elsewhere. Codify warns when the current desktop isn't GNOME, and most settings won't do anything there.
- `dock` needs Ubuntu Dock or the Dash to Dock extension. Ubuntu ships Ubuntu Dock. Plain GNOME on Fedora has no dock settings, so applying them fails with a message saying so.
- GNOME has no automatic light and dark switching, so `appearance` has no `auto` option.
- Speeds go from -1 to 1, with 0 as the default. `keyboard.repeatDelay` and `keyboard.repeatInterval` are in milliseconds, and lower values repeat sooner and faster.
