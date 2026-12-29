# macos-settings

Most macOS preferences are stored in the `defaults` system: key repeat, tracking speed, Dock size and position, and many others. Manually changing these on each new Mac takes a while.

This resource sets light, dark or auto appearance and common preferences for the mouse, keyboard, trackpad, Dock and desktop, so your new Mac feels like your old one. macOS only.

## How it works

Only declare settings you care about. Everything else keeps its current value:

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

Light and dark switch immediately through System Events. On first use, macOS asks if your terminal may control System Events. This dialog appears outside the terminal, so Codify displays a "waiting for you" panel pointing to it until you respond. If you say no, the setting is still saved, but it appears after you log out and log back in. `auto` always waits for the next switch or a new login.

Codify restarts the Dock after changing a Dock setting and restarts Finder after changing `showIcons`. Keyboard and mouse settings apply to apps opened afterwards, and some take effect only after you log out and log back in.

When you destroy the resource, it deletes the declared keys (and resets `appearance` to light), returning those settings to the macOS defaults.

## Notes

- `keyRepeat` and `initialKeyRepeat` go below what System Settings allows. Lower values repeat faster.
- `pressAndHold: false` turns off the accent popup when you hold a key, so the key repeats instead.
- `dock.hoverDelay: 0` with a small `dock.animationSpeed` (ex: `0.15`) makes an auto-hidden Dock show up right away instead of after a pause.
- `desktop.showIcons: false` only hides the icons. Your files stay in `~/Desktop`.
