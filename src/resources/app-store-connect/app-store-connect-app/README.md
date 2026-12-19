# app-store-connect-app

Before you can send an iPhone app to testers with TestFlight, it needs two things in your Apple Developer account: a registered bundle ID (the app's unique name, like `com.yourname.notes`) and an app record in [App Store Connect](https://appstoreconnect.apple.com), which is the app's page where builds, testers and App Store details live.

This resource sets both up. It registers the bundle ID through the App Store Connect API, then walks you through creating the app record, the one step Apple doesn't let tools do. Part of the [App Store Connect group](https://codifycli.com/resources/groups/app-store-connect).

## How it works

Codify uses the key saved by [app-store-connect-api-key](https://codifycli.com/resources/app-store-connect-api-key), which is added for you when it's missing.

1. If Apple doesn't know the bundle ID yet, Codify registers it. Bundle IDs are unique across all developers: if another team has it, the apply stops and asks you to pick another one.
2. If there's no app with that bundle ID, Codify opens Apps in App Store Connect and shows the form to fill in: New App, the iOS platform, the name, your language, the bundle ID it just registered, and a SKU (a reference only you see, the bundle ID by default).
3. When you press a key, Codify checks with Apple that the app exists, and waits again if it doesn't yet.

```json
[
  { "type": "app-store-connect-api-key", "os": ["macOS"] },
  {
    "type": "app-store-connect-app",
    "os": ["macOS"],
    "bundleId": "com.yourname.notes",
    "appName": "Notes by Yourname"
  }
]
```

Only whether the app exists is tracked. Change its name and other details in App Store Connect.

## Destroying

Does nothing. Apps are removed in App Store Connect (App Information > Remove App), and Apple keeps the name and bundle ID of an app that had builds uploaded.

## Notes

- The app name must be unique on the whole App Store, up to 30 characters. If it's taken, the form says so: change it there.
- If New App is greyed out or you see a banner about agreements, the Account Holder has to accept the latest Apple Developer Program License Agreement in [Business](https://appstoreconnect.apple.com/business).
- The bundle ID must match the one in your Xcode project. [fastlane-project](https://codifycli.com/resources/fastlane-project) sets it in the project for you.
- Apple's guide: [Add a new app](https://developer.apple.com/help/app-store-connect/create-an-app-record/add-a-new-app).
