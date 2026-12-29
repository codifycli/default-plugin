A live wallpaper is a video or animation that plays behind your windows instead of a still picture. macOS doesn't support this with your own videos, so you need a separate app. You can also put widgets (a clock, the weather, CPU use) on the desktop with an app called Übersicht.

This template installs a live wallpaper app and optionally Übersicht, then hides the desktop so the wallpaper can be seen. It asks for your preferred wallpaper app, whether to install Übersicht, and whether to hide the desktop icons and the Dock.

### What it does

1. **Installs the wallpaper app** you picked from Homebrew, a package manager for Mac apps. Codify installs Homebrew first if it's missing.
   ```bash
   brew install --cask phosphene
   ```
   - **Phosphene** (`phosphene`, the default) plays your own video loops on the desktop and lock screen. It needs macOS 26.
   - **WallpaperMachine** (`wallpapermachine`) plays wallpapers made for Wallpaper Engine, a popular Windows app. It needs macOS 15 on Apple Silicon.
   - **Aerial** (`aerial`) is a screensaver with the Apple TV's aerial footage. It needs macOS 15.

   Check your macOS version first, because Homebrew will refuse to install an app that your Mac can't run.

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

Steps 3 to 5 only run if you left "Hide desktop icons and the Dock" on. Then, open the wallpaper app and select a wallpaper or video. If you use Aerial, select it in **System Settings › Screen Saver**.

### Uninstalling

`codify uninstall @codify/macos-live-desktop` prompts you to select which Homebrew apps to uninstall, with the wallpaper app (and Übersicht, if you added it) pre-ticked. Homebrew itself won't be removed unless you also tick it. The Dock, desktop icon and click-to-show-desktop settings are restored to the macOS defaults, and Finder is restarted so the icons come back. The apps' settings, widgets and your videos are not deleted.
