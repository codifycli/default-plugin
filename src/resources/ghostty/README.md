# ghostty

[Ghostty](https://ghostty.org) is a terminal app for macOS and Linux, written by Mitchell Hashimoto (also of Vagrant and Terraform). It uses your graphics card to draw text, which keeps it fast with long logs, and it uses each system's own window toolkit, so it looks and behaves like the rest of your desktop, with tabs, split panes and menus. On a Mac, it also has a "quick terminal" that drops down from the top of the screen with a shortcut. All settings are in one plain text file.

This resource installs Ghostty and writes the font, color theme and other options to that file.

## How it works

```json
{
  "type": "ghostty",
  "theme": "Catppuccin Mocha",
  "fontFamily": "JetBrainsMono Nerd Font",
  "fontSize": 13,
  "settings": {
    "window-padding-x": "8",
    "cursor-style": "bar"
  },
  "extraConfig": "keybind = global:cmd+grave_accent=toggle_quick_terminal"
}
```

Ghostty is installed on macOS with Homebrew (`brew install --cask ghostty`), which installs the app to `/Applications/Ghostty.app`.

Ghostty only builds the Mac app itself. For Linux, the packages are built by the distributions and their communities, so Codify chooses the package that Ghostty's [install page](https://ghostty.org/docs/install/binary) lists for your system:

| System | Command |
|---|---|
| Arch, Manjaro, EndeavourOS | `sudo pacman -S ghostty` |
| Fedora | `sudo dnf copr enable scottames/ghostty`, then `sudo dnf install ghostty` (a community build) |
| Ubuntu 26.04 and newer | `sudo apt install ghostty` |
| Other Debian and Ubuntu versions, and the rest | `sudo snap install ghostty --classic` (Codify installs snapd first if it's missing) |

If Ghostty is already installed, Codify won't install the app but will write the settings.

Codify writes the settings to a marked block at the end of Ghostty’s config file, `~/.config/ghostty/config` (or `$XDG_CONFIG_HOME/ghostty`). If you already have a `config.ghostty` there, or on a Mac a config in `~/Library/Application Support/com.mitchellh.ghostty`, it writes to that. Ghostty uses the last value read for an option, so the block overrides your own lines above it. The config above writes:

```conf
# >>> codify ghostty >>>
theme = Catppuccin Mocha
font-family = "JetBrainsMono Nerd Font"
font-size = 13
window-padding-x = 8
cursor-style = bar
# extraConfig
keybind = global:cmd+grave_accent=toggle_quick_terminal
# <<< codify ghostty <<<
```

Ghostty ships with themes: `ghostty +list-themes` shows a preview. Ghostty's [config reference](https://ghostty.org/docs/config/reference) lists the option names. If an option is written more than once, such as `keybind` for shortcuts or `palette` for colors, it goes into `extraConfig`, which is written as is. Removing an option from `settings` removes it from the block.

Ghostty reads the file on startup. You can reload the config for currently open windows with Cmd+Shift+, on a Mac or Ctrl+Shift+, on Linux.

## Destroying

Destroying removes Codify's block from the config file (and the file, when nothing else was in it). On macOS it uninstalls the Homebrew cask. Running Homebrew's cleanup for Ghostty would also throw away `~/.config/ghostty` and `~/Library/Application Support/com.mitchellh.ghostty`, so Codify moves them aside while it runs and puts them back, so your own settings stay. A Ghostty you dragged into Applications yourself stays too. On Linux it removes the snap or the package, and on Fedora the COPR repository.

## Notes

- A prompt with icons, like [Starship](https://codifycli.com/resources/starship), needs a Nerd Font: install one with [nerd-fonts](https://codifycli.com/resources/nerd-fonts) and put its family name in `fontFamily`. `ghostty +list-fonts` shows the names Ghostty sees.
- The global quick terminal shortcut (`global:` keybinds) only works on macOS, and macOS asks for Accessibility access the first time.
- Other terminals Codify can set up: [kitty](https://codifycli.com/resources/kitty) and, on a Mac, [iTerm2](https://codifycli.com/resources/iterm2).
