# ios-app

iPhone and iPad apps are built in Xcode, Apple's editor, from an Xcode project. Making a new one by hand means clicking through Xcode's New Project window, then adding the things the App Store checks for later: an app icon, a launch screen, signing with your team, the export compliance setting.

This resource creates a new SwiftUI app with all of that in place, so it runs in the simulator right away and can be uploaded to TestFlight without changes.

## How it works

Codify writes the app's files and an [XcodeGen](https://github.com/yonaskolb/XcodeGen) `project.yml`, then runs `xcodegen generate` to make the `.xcodeproj` (XcodeGen is installed with Homebrew when it's missing). There are two templates:

- **notes** (the default): a small notes app. A list of notes saved on the device with SwiftData, swipe to delete, and an editor. It's a few short files that show how lists, navigation and storage fit together in SwiftUI.
- **empty**: one screen that says hello, to start from scratch.

Both target iOS 17, use automatic signing (with `teamId` when you set it), and have a 1024px app icon: a placeholder gradient that's valid for the App Store until you draw your own. The generated Info.plist answers the export compliance question (only standard encryption), so TestFlight doesn't hold builds for it.

```json
[
  {
    "type": "ios-app",
    "os": ["macOS"],
    "directory": "~/projects/notes",
    "appName": "Notes",
    "bundleId": "com.yourname.notes",
    "teamId": "AB12CD34EF",
    "template": "notes"
  }
]
```

Open it with `open ~/projects/notes/Notes.xcodeproj` and press Run. The Xcode target is named after `appName` without spaces.

The resource only creates the app: once the folder exists, nothing is changed again. To put it on TestFlight, add [fastlane-project](https://codifycli.com/resources/fastlane-project) and [fastlane-lane](https://codifycli.com/resources/fastlane-lane).

## Destroying

Does nothing. The app is your work, so Codify never deletes it.

## Notes

- Needs Xcode ([xcodes](https://codifycli.com/resources/xcodes)).
- You can keep using `project.yml` (edit it, then `xcodegen generate`) or ignore it and work in Xcode only. Teams use XcodeGen to avoid merge conflicts in the `.xcodeproj`.
- Replace the icon in `<App>/Assets.xcassets/AppIcon.appiconset/AppIcon.png` with a 1024x1024 PNG without transparency.
