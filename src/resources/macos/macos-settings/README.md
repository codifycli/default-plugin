# macos-settings

macOS keeps most of its preferences in the `defaults` system: tracking speed, key repeat, Dock size and position, and many more. Changing them by hand on every new Mac takes a while.

This resource sets light, dark or auto appearance and common preferences for the mouse, keyboard, trackpad, Dock and desktop, so a new Mac feels like your old one. macOS only.

## How it works

Declare only the settings you care about. Everything else keeps its current value:

```json
[
  {
    "type": "macos-settings",
    "os": ["macOS"],
    "appearance": "dark",
    "keyboard": {
      "keyRepeat": 2,
      "initialKeyRepeat": 15,
      "pressAndHold": false
    },
    "trackpad": { "speed": 2.5 },
    "dock": {
      "autohide": true,
      "iconSize": 48,
      "showRecents": false,
      "position": "left"
    }
  }
]
```

The available settings are:

- `appearance`: `light`, `dark` or `auto` (follows the time of day)
- `mouse`: `naturalScrolling`, `acceleration`, `speed`
- `keyboard`: `keyRepeat`, `initialKeyRepeat`, `pressAndHold`, `fnKeysAsStandardKeys`, `keyboardNavigation`
- `trackpad`: `speed`
- `dock`: `position`, `iconSize`, `autohide`, `hoverDelay`, `animationSpeed`, `showRecents`, `minimizeEffect`
- `desktop`: `showIcons`, `clickToShowDesktop`

Light and dark switch right away through System Events. The first time, macOS asks whether your terminal may control System Events. That dialog opens outside the terminal, so Codify shows a "waiting for you" panel pointing at it until you answer. If you say no, the setting is still saved and shows up after you log out and back in. `auto` always waits for the next switch or a new login.

Codify restarts the Dock after changing a Dock setting, and Finder after changing `showIcons`. Keyboard and mouse settings apply to apps opened afterwards, and some only take effect after you log out and back in.

Destroying the resource deletes the declared keys (and switches `appearance` back to light), which puts those settings back to the macOS defaults.

## Notes

- `keyRepeat` and `initialKeyRepeat` go below what System Settings allows. Lower values repeat faster.
- `pressAndHold: false` turns off the accent popup when you hold a key, so the key repeats instead.
- `dock.hoverDelay: 0` with a small `dock.animationSpeed` (ex: `0.15`) makes an auto-hidden Dock show up right away instead of after a pause.
- `desktop.showIcons: false` only hides the icons. Your files stay in `~/Desktop`.
