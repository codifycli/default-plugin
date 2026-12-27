# modifier-keys

Modifier keys are Control, Command, Option (Alt on a PC keyboard) and Shift, which you hold down with another key. People who use a Mac with a Linux or Windows machine often swap Control and Command, so copy, paste and other shortcuts use the same finger. Others map the rarely used Caps Lock to a second Control or Escape key, easier to reach from the home row, especially for Vim and Emacs users.

This resource remaps those keys on Linux (GNOME and KDE Plasma) and macOS using the same config.

## How it works

```json
[
  {
    "type": "modifier-keys",
    "capsLock": "escape",
    "swap": ["command-control"]
  }
]
```

On a Linux machine with a PC keyboard, write keys as printed on the keyboard:

```json
[
  {
    "type": "modifier-keys",
    "os": ["linux"],
    "capsLock": "control",
    "swap": ["super-control"]
  }
]
```

`capsLock` specifies what Caps Lock should do instead: `control`, `escape`, `super` (`command` on a Mac) or `backspace`. The key it turns into keeps working as before, so you get two of them.

`swap` defines pairs of keys to swap. Each modifier swap has a PC name and a Mac name that mean the same thing in either system: what a Mac calls Command is the Super key (the one with the Windows logo), and what a Mac calls Option is Alt.

| PC keyboard | Mac keyboard | Keys that trade places |
|-------------|--------------|------------------------|
| `super-control` | `command-control` | Super and Ctrl (Command and Control) |
| `alt-super` | `option-command` | Alt and Super (Option and Command) |
| `alt-control` | `option-control` | Alt and Ctrl (Option and Control) |
| `capsLock-control` | `capsLock-control` | Caps Lock and left Ctrl |
| `capsLock-escape` | `capsLock-escape` | Caps Lock and Escape |

Use the names that match your keyboard. Modifier swaps apply to both sides of the space bar. Each key can be remapped only once, so `["super-control", "alt-super"]` is rejected (both move Super), and a Caps Lock swap is rejected if `capsLock` is set. `super-control` and `command-control` together are rejected as they are the same swap.

`swap` is the complete list. Removing a swap from the list will undo the swap on the next apply. Omitting `swap` or `capsLock` from the config will leave existing remaps for it alone.

On macOS, Codify uses Apple's documented `hidutil` tool to remap keys. This takes effect immediately, but `hidutil` forgets the change on restart, so Codify also writes a LaunchAgent (`~/Library/LaunchAgents/com.codifycli.modifier-keys.plist`) to set the remap at each login. This remaps every keyboard, built in or external.

Codify sets XKB options on Linux, the same ones you can set in the GNOME Tweaks and Plasma keyboard settings (`ctrl:nocaps`, `altwin:swap_alt_win` and so on). They’re set in `org.gnome.desktop.input-sources xkb-options` using `gsettings` on GNOME, and in `~/.config/kxkbrc` on KDE Plasma. Any options you’ve set yourself, like a Compose key or a layout switching shortcut, are preserved.

## Destroying

Destroying the resource undoes the key mappings: on macOS it removes the `hidutil` mapping and the LaunchAgent, and on Linux it removes the options listed above, leaving your other XKB options in place.

## Notes

- On macOS, `hidutil` holds one mapping for the whole system. If you already remap keys with your own `hidutil` command or LaunchAgent, Codify replaces that mapping when it applies. Remaps made in System Settings > Keyboard > Keyboard Shortcuts > Modifier Keys, or with Karabiner-Elements, are separate and still apply on top of it, so use only one of them.
- Whether F1 to F12 act as standard function keys or as brightness and volume keys is a different setting: `keyboard.fnKeysAsStandardKeys` in [macos-settings](https://codifycli.com/resources/macos-settings).
- On Linux, run Codify from a terminal inside your desktop session. Other desktops (Sway, Hyprland, Xfce, Cinnamon) keep their keyboard settings elsewhere, and applying stops with an error saying so.
- GNOME normally applies the remaps as soon as they are saved, and KDE Plasma does when it picks up the reload signal. If the keys still act the old way after an apply, log out and back in. Codify prints this reminder on Linux.
- Many Linux layouts use the right Alt key as AltGr for typing accented letters. `option-command` and `option-control` can move it, so check that your accented letters still work after applying them.
