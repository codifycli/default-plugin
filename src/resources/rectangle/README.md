# rectangle

[Rectangle](https://rectangleapp.com) is a free app for macOS that moves and resizes windows with keyboard shortcuts. Windows has had this for years: drag a window to the side of the screen and it fills that half. macOS has no good version of it, so people coming from Windows (or anyone with a big monitor) install Rectangle to put two apps side by side, snap a window into a corner or a third of the screen, or send it to another display.

This resource installs Rectangle and sets its preferences: which shortcuts it uses, drag to snap, the gap between windows, whether it starts at login, and the hidden preferences that only exist as Terminal commands.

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

Rectangle is installed with Homebrew (`brew install --cask rectangle`) into `/Applications/Rectangle.app`. A copy you downloaded from the website is used as it is.

Its preferences live in `~/Library/Preferences/com.knollsoft.Rectangle.plist`, and Codify writes them with `defaults`. The config above runs:

```bash
defaults write com.knollsoft.Rectangle launchOnLogin -bool true
defaults write com.knollsoft.Rectangle alternateDefaultShortcuts -bool true
defaults write com.knollsoft.Rectangle windowSnapping -int 1
defaults write com.knollsoft.Rectangle gapSize -float 8
defaults write com.knollsoft.Rectangle subsequentExecutionMode -int 2
defaults write com.knollsoft.Rectangle repeatedMaximizeRestoresPrevious -bool true
```

`shortcuts` picks between Rectangle's recommended shortcuts (Control+Option plus an arrow key for halves, Control+Option+Return to maximize) and the ones Spectacle used (Option+Command plus an arrow). `settings` takes any preference from Rectangle's [Terminal commands page](https://github.com/rxhanson/Rectangle/blob/main/TerminalCommands.md): true or false is written as a bool, a whole number as an integer and anything else as a float or text. Preferences you don't list keep whatever they are.

Rectangle reads its preferences when it starts. If it's running, Codify quits it, writes them and opens it again. If it isn't, they're used the first time you open it.

## Destroying

Destroying quits Rectangle, deletes the preferences Codify set and uninstalls the Homebrew cask. Your other Rectangle preferences and custom shortcuts stay in the plist. A Rectangle that wasn't installed with Homebrew is left in Applications.

## Notes

- Rectangle moves other apps' windows, so macOS asks you to allow it under System Settings › Privacy & Security › Accessibility the first time you open it. Nothing works until you do, and Codify can't click that for you.
- With `launchOnLogin`, Rectangle adds itself to your login items the next time it starts.
- macOS only. Most Linux desktops (GNOME, KDE) snap windows to the screen edges already, and [gnome-settings](https://codifycli.com/resources/gnome-settings) can set their shortcuts.
