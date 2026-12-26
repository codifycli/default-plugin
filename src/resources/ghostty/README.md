# ghostty

[Ghostty](https://ghostty.org) is a terminal app for macOS and Linux, written by Mitchell Hashimoto (who also made Vagrant and Terraform). It draws text with your graphics card, so it stays fast with long logs, and it uses each system's own window toolkit, so tabs, split panes and menus look and behave like the rest of your desktop. On a Mac it also has a "quick terminal" that drops down from the top of the screen with a shortcut. Everything is set in one plain text file.

This resource installs Ghostty and writes its color theme, font and other options into that file.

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

On macOS Ghostty is installed with Homebrew (`brew install --cask ghostty`), which puts the app in `/Applications/Ghostty.app`.

The Ghostty project only builds the Mac app itself. On Linux the packages come from the distributions and their communities, so Codify picks the one Ghostty's [install page](https://ghostty.org/docs/install/binary) lists for your system:

| System | Command |
|---|---|
| Arch, Manjaro, EndeavourOS | `sudo pacman -S ghostty` |
| Fedora | `sudo dnf copr enable scottames/ghostty`, then `sudo dnf install ghostty` (a community build) |
| Ubuntu 26.04 and newer | `sudo apt install ghostty` |
| Other Debian and Ubuntu versions, and the rest | `sudo snap install ghostty --classic` (Codify installs snapd first if it's missing) |

If Ghostty is already installed, Codify leaves the app alone and only writes the settings.

The settings go in a marked block at the end of Ghostty's config file, `~/.config/ghostty/config` (or `$XDG_CONFIG_HOME/ghostty`). When you already have a `config.ghostty` there, or on a Mac a config in `~/Library/Application Support/com.mitchellh.ghostty`, Codify writes to that one. Ghostty uses the last value it reads for an option, so the block wins over your own lines above it. The config above writes:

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

Themes are built into Ghostty: `ghostty +list-themes` shows them with a preview. Option names are the ones in Ghostty's [config reference](https://ghostty.org/docs/config/reference). Options you write more than once, like `keybind` for shortcuts or `palette` for colors, go in `extraConfig`, which is written as is. Taking an option out of `settings` removes it from the block.

Ghostty reads the file when it starts. To apply changes to windows that are already open, reload the config with Cmd+Shift+, on a Mac or Ctrl+Shift+, on Linux.

## Destroying

Destroying removes Codify's block from the config file (and the file, when nothing else was in it). On macOS it uninstalls the Homebrew cask. Homebrew's cleanup for Ghostty would also throw away `~/.config/ghostty` and `~/Library/Application Support/com.mitchellh.ghostty`, so Codify moves them aside while it runs and puts them back: your own settings stay. A Ghostty you dragged into Applications yourself stays too. On Linux it removes the snap or the package, and on Fedora the COPR repository.

## Notes

- A prompt with icons, like [Starship](https://codifycli.com/resources/starship), needs a Nerd Font: install one with [nerd-fonts](https://codifycli.com/resources/nerd-fonts) and put its family name in `fontFamily`. `ghostty +list-fonts` shows the names Ghostty sees.
- The global quick terminal shortcut (`global:` keybinds) only works on macOS, and macOS asks for Accessibility access the first time.
- Other terminals Codify can set up: [kitty](https://codifycli.com/resources/kitty) and, on a Mac, [iTerm2](https://codifycli.com/resources/iterm2).
