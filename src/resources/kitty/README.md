# kitty

[kitty](https://sw.kovidgoyal.net/kitty/) is a terminal app for macOS and Linux that renders text with your graphics card, so it stays fast even when you scroll through long logs. It comes with tabs, split windows, font ligatures and inline images built in, and you can configure everything in a single text file, `kitty.conf`, which makes it easy to use the same terminal on all your computers.

This resource installs kitty and writes its color theme, font and other options to that file.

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

On macOS, install kitty with Homebrew (`brew install --cask kitty`). This installs the app in `/Applications/kitty.app` and adds the `kitty` and `kitten` commands to your PATH.

On Linux, Codify runs kitty's own installer, since Linux distributions often ship an old kitty. It downloads the newest kitty release into `~/.local/kitty.app`, then does the steps from kitty's install guide that the installer leaves to you: linking `kitty` and `kitten` into `/usr/local/bin` (which asks for your password) and copying kitty's two `.desktop` files into `~/.local/share/applications` so kitty shows up in your app launcher. By hand:

```bash
curl -L https://sw.kovidgoyal.net/kitty/installer.sh | sh /dev/stdin launch=n
sudo ln -sf ~/.local/kitty.app/bin/kitty ~/.local/kitty.app/bin/kitten /usr/local/bin/
cp ~/.local/kitty.app/share/applications/kitty*.desktop ~/.local/share/applications/
```

The `.desktop` files that Codify copies use the full path to the kitty binary and icon. If kitty is already installed (e.g. from your package manager), Codify will use that.

Add the settings to a marked block at the end of `kitty.conf` in `~/.config/kitty` (or `$XDG_CONFIG_HOME/kitty`, `$KITTY_CONFIG_DIRECTORY`, or on a Mac `~/Library/Preferences/kitty` if you already have one there). Since kitty reads the last value for an option, the block overrides your own lines above it. The config above writes:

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

Codify calls `kitten themes --dump-theme "Tokyo Night"` to download kitty's theme collection and save the colors to `codify-theme.conf` next to `kitty.conf`. You can browse the whole collection with `kitten themes`. Options that kitty reads more than once, like `map` for shortcuts or `symbol_map`, go in `extraConfig`, which is written as is. Removing an option from `settings` removes it from the block.

Open kitty windows reload `kitty.conf` after every change (Codify sends them `SIGUSR1`, just as if you pressed Ctrl+Shift+F5).

## Destroying

Destroying removes Codify's block from `kitty.conf` (and the file, if nothing else was in it), and `codify-theme.conf`. On macOS, it uninstalls the Homebrew cask. On Linux, it deletes `~/.local/kitty.app`, the two links in `/usr/local/bin`, and the `.desktop` files. Any kitty installed by your package manager will remain.

## Notes

- Fonts with icons (for a [Starship](https://codifycli.com/resources/starship) prompt, say) need a Nerd Font: install one with [nerd-fonts](https://codifycli.com/resources/nerd-fonts) and put its family name in `fontFamily`. `kitty list-fonts` shows the names kitty sees.
- kitty needs OpenGL 3.1. Very old graphics drivers and some virtual machines without 3D acceleration can't run it.
- On a Mac, [iTerm2](https://codifycli.com/resources/iterm2) is the other popular choice.
