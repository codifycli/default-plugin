A live wallpaper is a video or animation that plays behind your windows in place of a still picture. macOS can't do this with your own videos, so it takes a separate app. Widgets (a clock, the weather, CPU use) can sit on the desktop too, with an app called Übersicht.

This template installs a live wallpaper app and, if you like, Übersicht, then clears the desktop so the wallpaper shows. It asks which wallpaper app you want, whether to add Übersicht, and whether to hide the desktop icons and the Dock.

### What it does

1. **Installs the wallpaper app** you picked from Homebrew, a package manager for Mac apps. Codify installs Homebrew first if it's missing.
   ```bash
   brew install --cask phosphene
   ```
   - **Phosphene** (`phosphene`, the default) plays your own video loops on the desktop and lock screen. It needs macOS 26.
   - **WallpaperMachine** (`wallpapermachine`) plays wallpapers made for Wallpaper Engine, a popular Windows app. It needs macOS 15 on Apple Silicon.
   - **Aerial** (`aerial`) is a screensaver with the Apple TV's aerial footage. It needs macOS 15.

   Homebrew won't install an app your Mac can't run, so check your macOS version first.

2. **Installs Übersicht** if you said yes. Widgets are downloaded separately from its [widget gallery](https://tracesof.net/uebersicht-widgets/).
   ```bash
   brew install --cask ubersicht
   ```

3. **Hides the Dock** until your pointer reaches the edge of the screen, and stops it from showing recently used apps. The Dock restarts to pick up the change.
   ```bash
   defaults write com.apple.dock autohide -bool true
   defaults write com.apple.dock show-recents -bool false
   killall Dock
   ```

4. **Hides the desktop icons.** Your files stay in `~/Desktop` (`~` is your home folder), they just aren't drawn on top of the wallpaper. Finder restarts so the icons disappear right away.
   ```bash
   defaults write com.apple.finder CreateDesktop -bool false
   killall Finder
   ```

5. **Stops a click on the wallpaper from moving your windows aside.** Since macOS 14, clicking the desktop sweeps every window off screen to show it, which is easy to do by accident when the wallpaper is the thing you're looking at.
   ```bash
   defaults write com.apple.WindowManager EnableStandardClickToShowDesktop -bool false
   ```

Steps 3 to 5 only run if you kept "Hide desktop icons and the Dock" on. Afterwards, open the wallpaper app and give it a video or wallpaper. For Aerial, pick it in **System Settings › Screen Saver**.

### Uninstalling

`codify uninstall @codify/macos-live-desktop` asks which Homebrew apps to remove, with the wallpaper app (and Übersicht, if you added it) ticked. Homebrew itself is only removed if you tick it too. The Dock, desktop icon and click-to-show-desktop settings go back to the macOS defaults, and Finder restarts so the icons come back. Your videos, widgets and the apps' settings aren't deleted.
