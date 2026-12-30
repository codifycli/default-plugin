# windows-settings

Windows keeps most of your personal preferences in the registry, a database of settings that the Settings app, File Explorer and Control Panel read and write. Setting up a new PC usually means clicking through the same pages every time: dark mode, showing file extensions, moving the taskbar to the left, turning off suggestions in Start.

This resource sets those preferences for your user, straight in the registry. It only touches your own settings (`HKEY_CURRENT_USER`), so it needs no administrator rights.

## How it works

Each setting is one value in the registry (mouse acceleration is three, which Windows always changes together). Codify reads them with `Get-ItemProperty` and writes them with `New-ItemProperty`, creating the key when it's missing. A value that was never set counts as Windows' default, so the plan only shows real changes.

| Parameter | Registry value (under `HKCU\`) |
| --- | --- |
| `appsTheme` | `Software\Microsoft\Windows\CurrentVersion\Themes\Personalize\AppsUseLightTheme` |
| `systemTheme` | `Software\Microsoft\Windows\CurrentVersion\Themes\Personalize\SystemUsesLightTheme` |
| `showFileExtensions` | `Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\HideFileExt` |
| `showHiddenFiles` | `Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\Hidden` |
| `taskbarAlignment` | `Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\TaskbarAl` |
| `searchBoxMode` | `Software\Microsoft\Windows\CurrentVersion\Search\SearchboxTaskbarMode` |
| `startShowRecentFiles` | `Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\Start_TrackDocs` |
| `startShowRecommendations` | `Software\Microsoft\Windows\CurrentVersion\Explorer\Advanced\Start_IrisRecommendations` |
| `mouseAcceleration` | `Control Panel\Mouse\MouseSpeed`, `MouseThreshold1`, `MouseThreshold2` |
| `keyRepeatDelay` | `Control Panel\Keyboard\KeyboardDelay` |
| `keyRepeatRate` | `Control Panel\Keyboard\KeyboardSpeed` |

Light and dark mode change right away. File Explorer, the taskbar and Start read their settings when Explorer starts, so Codify tells you to restart Explorer or sign out; it never closes Explorer for you, since that would close your File Explorer windows. Mouse and keyboard settings apply after you sign out and back in.

```json
[
  {
    "type": "windows-settings",
    "appsTheme": "dark",
    "systemTheme": "dark",
    "showFileExtensions": true,
    "showHiddenFiles": true,
    "taskbarAlignment": "left",
    "searchBoxMode": "icon",
    "startShowRecommendations": false,
    "mouseAcceleration": false
  }
]
```

## Destroying

Destroying does nothing: your settings stay as they are, because Codify can't know what they were before. Change them back in Settings, or apply the values you want.

## Notes

- `taskbarAlignment`, `startShowRecommendations` and the `iconAndLabel` search box are Windows 11 settings. Windows 10 ignores them.
- The macOS counterpart is [macos-settings](https://codifycli.com/resources/macos-settings).
