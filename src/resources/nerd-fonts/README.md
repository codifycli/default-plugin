# nerd-fonts

Many file managers, editor themes and terminal prompts (like powerlevel10k or Starship) display little symbols: a Python logo next to the Python version, a branch icon next to the git branch, arrows between sections. These characters aren't available in ordinary fonts, so they appear as empty boxes or question marks. [Nerd Fonts](https://www.nerdfonts.com) are popular programming fonts (Cascadia Code, Meslo, Fira Code, JetBrains Mono and about seventy more) with thousands of these icons added.

This resource downloads the Nerd Fonts you list and installs them for your user, on macOS, Linux and Windows.

## How it works

```json
[
  {
    "type": "nerd-fonts",
    "fonts": ["JetBrainsMono", "Meslo"]
  }
]
```

These are the archive names on the [Nerd Fonts releases page](https://github.com/ryanoasis/nerd-fonts/releases/latest). They don't always match the font's name: Cascadia Code is `CascadiaCode`, but the font inside is called CaskaydiaCove Nerd Font, and Source Code Pro becomes SauceCodePro Nerd Font. That is the name you'll see in your terminal's font list.

Codify downloads `<name>.zip` from the newest release, then unzips it. Each font comes with three families: normal, `Mono` (each icon is one character wide, best for terminals), and `Propo` (icons as wide as they need). It installs all of them, with every weight.

- **macOS**: the `.ttf` and `.otf` files go into `~/Library/Fonts`, where macOS finds them by itself. A file that is already there, from a Homebrew cask like `font-jetbrains-mono-nerd-font` for example, isn't copied over.
- **Linux**: the files go into `~/.local/share/fonts/NerdFonts/<name>` (under `$XDG_DATA_HOME` if you set it), then Codify runs `fc-cache` so apps see them. Codify needs `unzip`, which it installs first.
- **Windows**: Codify unzips the archive with PowerShell's `Expand-Archive` and copies the files into `%LOCALAPPDATA%\Microsoft\Windows\Fonts`, the folder of fonts installed for one user. It then registers each file under `HKCU\Software\Microsoft\Windows NT\CurrentVersion\Fonts` and loads it, so apps you open next can use it without signing out first. No administrator rights are needed. Like on macOS, a file that is already in the folder isn't copied over.

Codify keeps a list of the files it copied for each font, in `~/Library/Application Support/Codify/nerd-fonts` on macOS, `~/.local/share/codify/nerd-fonts` on Linux and `%LOCALAPPDATA%\Codify\nerd-fonts` on Windows. That list is how it knows which fonts are installed and what to delete. Fonts you installed some other way aren't on it, so Codify doesn't see them.

Once a font is installed, Codify doesn't update it. To get the latest release of a font, remove it from the list, apply, and then add it back.

## Destroying

`codify destroy nerd-fonts` asks which fonts to remove and deletes the files Codify copied for them. Files that were already there before Codify installed the font are left alone. On Windows, Codify also removes their registry entries first. A font file that an open app is still using can't be deleted: Codify says which ones, and you can delete them once the app is closed.

## Notes

- Installing the font doesn't switch your terminal to it. Pick it in your terminal's settings: Terminal on macOS under Settings > Profiles > Text, iTerm2 under Profiles > Text, GNOME Terminal under Preferences > your profile > Custom font, Windows Terminal under Settings > your profile > Appearance > Font face. Look for the name with "Nerd Font" or "Nerd Font Mono" at the end.
- On Windows with WSL, a resource without a target that also runs on Linux goes to WSL. Your terminal draws the text on Windows, so add `"target": "windows"` there.
- Apps that are already open may need a restart to see new fonts.
- Some fonts are large downloads: `Iosevka` and `Noto` are a few hundred megabytes. `NerdFontsSymbolsOnly` has only the icons, if you'd rather keep your font and add the symbols as a fallback.
- [starship](https://codifycli.com/resources/starship) sets up a prompt that uses these icons.
