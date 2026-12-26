A terminal is the window where you type commands. Every computer comes with one, but the built-in ones are plain: small text, few colors, and tabs or split windows that take some digging to find. Ghostty is a free terminal app for macOS and Linux, made by Mitchell Hashimoto, that draws its text with your graphics card so it stays quick even when a command prints thousands of lines. It uses each system's own window toolkit, so its tabs, splits and menus feel like the rest of your desktop, and all of its settings live in one text file.

This template installs Ghostty and gives it a color theme, a readable font at the size you pick and a few small fixes. It asks which theme and font you want, the font size, whether you want a drop down terminal on your Mac, and whether to add the Starship prompt.

### What it does

1. **Installs the font** if you picked JetBrains Mono. It comes from [Nerd Fonts](https://www.nerdfonts.com), a set of coding fonts with icons added, and goes in `~/Library/Fonts` on a Mac or `~/.local/share/fonts/NerdFonts` on Linux (`~` is your home folder).

2. **Installs Ghostty.** On a Mac that's Homebrew, which puts it in `/Applications/Ghostty.app`:
   ```bash
   brew install --cask ghostty
   ```
   The Ghostty project only builds the Mac app, so on Linux the package comes from your distribution: `sudo pacman -S ghostty` on Arch, the community `scottames/ghostty` repository on Fedora (`sudo dnf copr enable scottames/ghostty` then `sudo dnf install ghostty`), `sudo apt install ghostty` on Ubuntu 26.04 and newer, and the snap everywhere else:
   ```bash
   sudo snap install ghostty --classic
   ```
   A Ghostty you already have is used as it is.

3. **Writes the settings** in a marked block at the end of `~/.config/ghostty/config`. Lines you wrote yourself stay, and Ghostty uses the last value it reads, so the block wins. With the default answers it holds:
   ```conf
   # >>> codify ghostty >>>
   theme = Catppuccin Mocha
   font-family = "JetBrainsMono Nerd Font"
   font-size = 14
   window-padding-x = 8
   window-padding-y = 6
   cursor-style = bar
   mouse-hide-while-typing = true
   copy-on-select = clipboard
   # <<< codify ghostty <<<
   ```
   That's a little space around the text, a thin bar for the cursor, the mouse pointer hidden while you type, and selected text copied to the clipboard right away. The theme is one of the few hundred built into Ghostty, so nothing is downloaded for it.

4. **Adds the drop down terminal shortcut**, if you asked for it on a Mac. It's one more line in the block:
   ```conf
   keybind = global:cmd+grave_accent=toggle_quick_terminal
   ```
   Cmd+` then slides a terminal down from the top of the screen in any app. macOS only allows shortcuts that work in every app once you give Ghostty Accessibility access in System Settings.

5. **Adds the Starship prompt**, if you asked for it, with its Tokyo Night look when you have the Nerd Font, or a plain text one without it ([starship](https://codifycli.com/resources/starship) has the details). It's written to `~/.config/starship.toml` and turned on at the end of `~/.zshrc` or `~/.bashrc`.

Ghostty reads its config when it starts. If it was already open, reload it with Cmd+Shift+, (Ctrl+Shift+, on Linux).

### Uninstalling

`codify uninstall @codify/ghostty` removes Codify's block from the config (and the file, if nothing else was in it) and Ghostty itself: the Homebrew cask on a Mac, and on Linux the snap or the package (and on Fedora the COPR repository). It also removes the font and Starship if the template added them.
