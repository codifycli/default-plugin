# rectangle

[Rectangle](https://rectangleapp.com) is a free macOS app that lets you move and resize windows using keyboard shortcuts. Windows has supported this for years: you can drag a window to the side of the screen and it fills that half of the screen. macOS has no good equivalent, so people coming from Windows (or anyone using a big monitor) install Rectangle to arrange two apps side by side, snap a window to a corner or a third of the screen, or move a window to another display.

Installs Rectangle and sets its preferences: shortcuts, drag to snap, window gap, launch at login, and hidden preferences that are only available as Terminal commands.

## How it works

```json
{
  "type": "rectangle",
  "launchOnLogin": true,
  "shortcuts": "recommended",
  "dragToSnap": true,
  "gapSize": 8,
  "settings": {
    "subsequentExecutionMode": 2,
    "repeatedMaximizeRestoresPrevious": true
  }
}
```

Homebrew (`brew install --cask rectangle`) installs Rectangle into `/Applications/Rectangle.app`. If you downloaded a copy from the website, it is used as it is.

Rectangle stores its preferences in `~/Library/Preferences/com.knollsoft.Rectangle.plist`. Codify uses `defaults` to write them. This config will run:

```bash
defaults write com.knollsoft.Rectangle launchOnLogin -bool true
defaults write com.knollsoft.Rectangle alternateDefaultShortcuts -bool true
defaults write com.knollsoft.Rectangle windowSnapping -int 1
defaults write com.knollsoft.Rectangle gapSize -float 8
defaults write com.knollsoft.Rectangle subsequentExecutionMode -int 2
defaults write com.knollsoft.Rectangle repeatedMaximizeRestoresPrevious -bool true
```

`shortcuts` chooses between Rectangle's recommended shortcuts (Control+Option plus an arrow key for halves, Control+Option+Return to maximize) and Spectacle's shortcuts (Option+Command plus an arrow). `settings` accepts any preference listed on Rectangle's [Terminal commands page](https://github.com/rxhanson/Rectangle/blob/main/TerminalCommands.md). Use a bool for true or false, an integer for a whole number and a float or text for anything else. Any preference you don't specify will retain its current value.

Rectangle reads its preferences when it starts. If Rectangle is running when Codify writes its preferences, Codify quits it and opens it again. Otherwise, the preferences will be read the next time you open Rectangle.

## Destroying

Destroying quits Rectangle, removes the preferences that Codify set, and uninstalls the Homebrew cask. It leaves the custom shortcuts and other Rectangle preferences in the plist. It also leaves a Rectangle that was not installed with Homebrew in Applications.

## Notes

- Rectangle moves other apps' windows, so macOS asks you to allow it under System Settings › Privacy & Security › Accessibility the first time you open it. Nothing works until you do, and Codify can't click that for you.
- With `launchOnLogin`, Rectangle adds itself to your login items the next time it starts.
- macOS only. Most Linux desktops (GNOME, KDE) snap windows to the screen edges already, and [gnome-settings](https://codifycli.com/resources/gnome-settings) can set their shortcuts.
