# modifier-keys

Modifier keys are the keys you hold down with another key: Control, Command, Option (Alt on a PC keyboard) and Shift. People who switch between a Mac and a Linux or Windows machine often swap Command and Control so that copy, paste and the rest of their shortcuts stay under the same finger. Others turn the rarely used Caps Lock into a second Control or Escape key, which is easier to reach from the home row, especially for Vim and Emacs users.

This resource sets up those remaps on macOS and on Linux (GNOME and KDE Plasma) from the same config.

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

On a Linux machine with a PC keyboard, write the keys the way they are printed on it:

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

`capsLock` decides what Caps Lock does instead: `control`, `escape`, `super` (`command` on a Mac) or `backspace`. The key it turns into keeps working as before, so you end up with two of them.

`swap` lists pairs of keys that trade places. Every modifier swap has a PC name and a Mac name, and the two mean the same thing on either system: the Super key (the one with the Windows logo) is where a Mac has Command, and Alt is where it has Option.

| PC keyboard | Mac keyboard | Keys that trade places |
|-------------|--------------|------------------------|
| `super-control` | `command-control` | Super and Ctrl (Command and Control) |
| `alt-super` | `option-command` | Alt and Super (Option and Command) |
| `alt-control` | `option-control` | Alt and Ctrl (Option and Control) |
| `capsLock-control` | `capsLock-control` | Caps Lock and left Ctrl |
| `capsLock-escape` | `capsLock-escape` | Caps Lock and Escape |

Use whichever names match the keyboard in front of you. Modifier swaps cover the keys on both sides of the space bar. A key can only be remapped once, so `["super-control", "alt-super"]` is rejected (both move Super), and so is a Caps Lock swap when `capsLock` is set. `super-control` and `command-control` together are rejected too, since they are the same swap.

The `swap` list is the complete list: a swap you remove from it is undone on the next apply. When you leave `capsLock` or `swap` out of the config, the remaps you already have for it stay as they are.

On macOS Codify uses `hidutil`, the tool Apple documents for remapping keys. The change works right away, but `hidutil` forgets it on restart, so Codify also writes a LaunchAgent (`~/Library/LaunchAgents/com.codifycli.modifier-keys.plist`) that sets it again at every login. The remaps apply to every keyboard, built in or external.

On Linux Codify sets XKB options, the same ones the GNOME Tweaks and Plasma keyboard settings use (`ctrl:nocaps`, `altwin:swap_alt_win` and so on). On GNOME they go in `org.gnome.desktop.input-sources xkb-options` with `gsettings`, and on KDE Plasma in `~/.config/kxkbrc`. Options you set yourself, like a Compose key or a layout switching shortcut, are kept.

## Destroying

Destroying the resource puts the keys back: on macOS it clears the `hidutil` mapping and deletes the LaunchAgent, and on Linux it removes the options listed above and leaves your other XKB options in place.

## Notes

- On macOS, `hidutil` holds one mapping for the whole system. If you already remap keys with your own `hidutil` command or LaunchAgent, Codify replaces that mapping when it applies. Remaps made in System Settings > Keyboard > Keyboard Shortcuts > Modifier Keys, or with Karabiner-Elements, are separate and still apply on top of it, so use only one of them.
- Whether F1 to F12 act as standard function keys or as brightness and volume keys is a different setting: `keyboard.fnKeysAsStandardKeys` in [macos-settings](https://codifycli.com/resources/macos-settings).
- On Linux, run Codify from a terminal inside your desktop session. Other desktops (Sway, Hyprland, Xfce, Cinnamon) keep their keyboard settings elsewhere, and applying stops with an error saying so.
- GNOME normally applies the remaps as soon as they are saved, and KDE Plasma does when it picks up the reload signal. If the keys still act the old way after an apply, log out and back in. Codify prints this reminder on Linux.
- Many Linux layouts use the right Alt key as AltGr for typing accented letters. `option-command` and `option-control` can move it, so check that your accented letters still work after applying them.
