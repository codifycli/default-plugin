# nerd-fonts

Terminal prompts like Starship and powerlevel10k, file managers and editor themes draw little symbols: a branch icon next to the git branch, a Python logo next to the Python version, arrows between sections. Ordinary fonts don't have those characters, so you see empty boxes or question marks. [Nerd Fonts](https://www.nerdfonts.com) are popular programming fonts (JetBrains Mono, Fira Code, Meslo, Cascadia Code and about seventy more) with thousands of these icons added.

This resource downloads the Nerd Fonts you list and installs them for your user, on macOS and Linux.

## How it works

```json
[
  {
    "type": "nerd-fonts",
    "fonts": ["JetBrainsMono", "Meslo"]
  }
]
```

The names are the archive names on the [Nerd Fonts releases page](https://github.com/ryanoasis/nerd-fonts/releases/latest), which aren't always the font's own name: Cascadia Code is `CascadiaCode`, but the font inside is called CaskaydiaCove Nerd Font, and Source Code Pro becomes SauceCodePro Nerd Font. That's how they show up in your terminal's font list.

For each font Codify downloads `<name>.zip` from the newest release and unzips it. A font comes as three families: the normal one, `Mono` (every icon is one character wide, best for terminals) and `Propo` (icons as wide as they need). All of them are installed, with every weight.

- **macOS**: the `.ttf` and `.otf` files go into `~/Library/Fonts`, where macOS finds them by itself. A file that is already there, from a Homebrew cask like `font-jetbrains-mono-nerd-font` for example, isn't copied over.
- **Linux**: the files go into `~/.local/share/fonts/NerdFonts/<name>` (under `$XDG_DATA_HOME` if you set it), then Codify runs `fc-cache` so apps see them. Codify needs `unzip`, which it installs first.

Codify keeps a list of the files it copied for each font, in `~/Library/Application Support/Codify/nerd-fonts` on macOS and `~/.local/share/codify/nerd-fonts` on Linux. That list is how it knows which fonts are installed and what to delete. Fonts you installed some other way aren't on it, so Codify doesn't see them.

Codify doesn't update a font once it's installed. Remove it from the list, apply, and add it back to get the newest release.

## Destroying

`codify destroy nerd-fonts` asks which fonts to remove and deletes the files Codify copied for them. Files that were already there before Codify installed the font are left alone.

## Notes

- Installing the font doesn't switch your terminal to it. Pick it in your terminal's settings: Terminal on macOS under Settings > Profiles > Text, iTerm2 under Profiles > Text, GNOME Terminal under Preferences > your profile > Custom font. Look for the name with "Nerd Font" or "Nerd Font Mono" at the end.
- Apps that are already open may need a restart to see new fonts.
- Some fonts are large downloads: `Iosevka` and `Noto` are a few hundred megabytes. `NerdFontsSymbolsOnly` has only the icons, if you'd rather keep your font and add the symbols as a fallback.
- [starship](https://codifycli.com/resources/starship) sets up a prompt that uses these icons.
