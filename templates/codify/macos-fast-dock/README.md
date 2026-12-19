The Dock is the row of app icons at the edge of a Mac's screen. You can set it to hide itself so windows get the whole screen, but then macOS waits about half a second after your pointer reaches the edge before it starts sliding the Dock back in. System Settings has no option for that wait or for the speed of the slide.

Both are hidden preferences you can change from the terminal. This template turns on auto-hide and sets them for you. It asks one question: how long the slide should take, in seconds (0.15 by default, 0 for no animation at all).

### What it does

1. **Makes the Dock hide itself and come back right away.** Codify writes three Dock preferences with `defaults`, the Mac's command for app settings, then restarts the Dock so the change shows immediately.
   ```bash
   defaults write com.apple.dock autohide -bool true
   defaults write com.apple.dock autohide-delay -float 0
   defaults write com.apple.dock autohide-time-modifier -float 0.15
   killall Dock
   ```
   `autohide-delay` is the wait before the Dock appears and `autohide-time-modifier` is how long it takes to slide in. The template does nothing on Linux.

### Uninstalling

`codify uninstall @codify/macos-fast-dock` deletes the three preferences and restarts the Dock, which puts it back to the macOS defaults: always visible, and with the usual wait and slide if you turn auto-hide on again.
