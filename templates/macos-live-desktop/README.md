## Live desktop for macOS

macOS can't play animated wallpapers by itself, so this template installs an app that does, then tidies the desktop so the wallpaper is the star.

### What you choose
- **Wallpaper app**
  - `phosphene`: your own video loops on the desktop and lock screen (macOS 26+)
  - `wallpapermachine`: plays Wallpaper Engine wallpapers (macOS 15+, Apple Silicon only)
  - `aerial`: the Apple TV drone footage screensaver (macOS 15+); pair it with Apple's built-in Aerial wallpapers
- **Übersicht widgets**: clocks, weather and system stats drawn on the desktop
- **Clean desktop**: hides desktop icons, auto-hides the Dock, hides recent apps and stops a click on the wallpaper from moving every window aside (macOS 14+)

### After it runs
Open your wallpaper app from Applications, pick a wallpaper and allow it to open at login. To bring desktop icons back:

```bash
defaults write com.apple.finder CreateDesktop -bool true && killall Finder
```
