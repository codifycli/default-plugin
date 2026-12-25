# kitty

[kitty](https://sw.kovidgoyal.net/kitty/) is a terminal app for macOS and Linux. It draws text with your graphics card, so scrolling through long logs stays smooth, and it has tabs, split windows, font ligatures and inline images built in. Everything about it is set in one text file, `kitty.conf`, which makes it easy to keep the same terminal on every computer.

This resource installs kitty and writes its color theme, font and other options into that file.

## How it works

```json
{
  "type": "kitty",
  "theme": "Tokyo Night",
  "fontFamily": "JetBrainsMono Nerd Font",
  "fontSize": 13,
  "settings": {
    "window_padding_width": "8",
    "cursor_shape": "beam"
  },
  "extraConfig": "map ctrl+shift+t new_tab_with_cwd"
}
```

On macOS kitty is installed with Homebrew (`brew install --cask kitty`), which puts the app in `/Applications/kitty.app` and the `kitty` and `kitten` commands on your PATH.

Linux distributions often ship an old kitty, so on Linux Codify runs kitty's own installer, which downloads the newest release into `~/.local/kitty.app`. Then it does the steps from kitty's install guide that the installer leaves to you: it links `kitty` and `kitten` into `/usr/local/bin` (this asks for your password) and copies kitty's two `.desktop` files into `~/.local/share/applications` so kitty shows up in your app launcher. By hand:

```bash
curl -L https://sw.kovidgoyal.net/kitty/installer.sh | sh /dev/stdin launch=n
sudo ln -sf ~/.local/kitty.app/bin/kitty ~/.local/kitty.app/bin/kitten /usr/local/bin/
cp ~/.local/kitty.app/share/applications/kitty*.desktop ~/.local/share/applications/
```

The copied `.desktop` files point at the full path of kitty and its icon. If kitty is already installed (from your package manager, say), Codify uses that one.

The settings go in a marked block at the end of `kitty.conf`, in `~/.config/kitty` (or `$XDG_CONFIG_HOME/kitty`, `$KITTY_CONFIG_DIRECTORY`, or on a Mac `~/Library/Preferences/kitty` when that's where yours already is). kitty uses the last value it reads for an option, so the block wins over your own lines above it. The config above writes:

```conf
# >>> codify kitty >>>
# theme: Tokyo Night
include codify-theme.conf
font_family JetBrainsMono Nerd Font
font_size 13
window_padding_width 8
cursor_shape beam
# extraConfig
map ctrl+shift+t new_tab_with_cwd
# <<< codify kitty <<<
```

For the theme, Codify runs `kitten themes --dump-theme "Tokyo Night"`, which downloads kitty's theme collection, and saves the colors to `codify-theme.conf` next to `kitty.conf`. `kitten themes` with no arguments lets you browse them all. Options kitty reads more than once, like `map` for shortcuts or `symbol_map`, go in `extraConfig`, which is written as is. Taking an option out of `settings` removes it from the block.

Open kitty windows reload `kitty.conf` after every change (Codify sends them `SIGUSR1`, the same as pressing Ctrl+Shift+F5).

## Destroying

Destroying removes Codify's block from `kitty.conf` (and the file, when nothing else was in it) and `codify-theme.conf`. On macOS it uninstalls the Homebrew cask. On Linux it deletes `~/.local/kitty.app`, the two links in `/usr/local/bin` and the `.desktop` files. A kitty from your package manager stays.

## Notes

- Fonts with icons (for a [Starship](https://codifycli.com/resources/starship) prompt, say) need a Nerd Font: install one with [nerd-fonts](https://codifycli.com/resources/nerd-fonts) and put its family name in `fontFamily`. `kitty list-fonts` shows the names kitty sees.
- kitty needs OpenGL 3.1. Very old graphics drivers and some virtual machines without 3D acceleration can't run it.
- On a Mac, [iTerm2](https://codifycli.com/resources/iterm2) is the other popular choice.
