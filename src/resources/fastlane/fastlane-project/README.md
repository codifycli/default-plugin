# fastlane-project

[fastlane](https://fastlane.tools) automates the process of building, signing and uploading mobile apps. You define build, signing and upload steps as lanes in a `fastlane/Fastfile`, and can then invoke them with a single command. Setting up fastlane manually requires running `fastlane init`, creating a Gemfile, adding plugins, and figuring out how to configure Xcode signing and the upload actions.

This resource adds fastlane to an iOS, Android or Flutter project with two lanes to get your app on testers' phones, so that your first deploy works without writing any Ruby. Part of the [fastlane group](https://codifycli.com/resources/groups/fastlane).

## How it works

Codify writes these files to the project (or to the `ios/` and `android/` folders of a Flutter project), each with a `codify fastlane-project` block. Anything outside the block is never changed:

- `Gemfile`: fastlane, and the line that loads plugins. Codify skips what's already there.
- `fastlane/Pluginfile`: the Firebase App Distribution plugin, for the Android lane.
- `fastlane/Fastfile`: the lanes below.

It then runs `bundle install` to generate `Gemfile.lock`. Commit all of them to ensure your team and CI use the same fastlane. The apply requires Ruby 3.3 or newer and stops with a hint if the project's Ruby is older (macOS ships with 2.6).

**`ios testflight`** (with `ios`) builds the app and uploads it to TestFlight:

1. Logs in to App Store Connect with the key from [app-store-connect-api-key](https://codifycli.com/resources/app-store-connect-api-key). No Apple ID password or 2FA.
2. Asks TestFlight for the newest build number of the app and uses the next one. Every upload needs a higher number.
3. Turns on automatic signing with your team and sets the bundle ID on the app target. Xcode then makes the certificate and provisioning profile itself (cloud signing, which is why the key needs the Admin role).
4. Builds and exports for the App Store with `build_app`, and uploads with `upload_to_testflight`. It doesn't wait for Apple to process the build, which takes 5 to 30 minutes. TestFlight emails you when it's ready.

It also marks the app as using only standard encryption, so the build isn't held for the export compliance question. For Flutter, it first runs `flutter build ios --config-only` to install CocoaPods and set the build number.

**`android firebase`** (with `android`) builds an APK and distributes it to your testers via [Firebase App Distribution](https://firebase.google.com/docs/app-distribution):

1. Builds `:app:assembleDebug`, or `flutter build apk --release` for Flutter. Both are signed with Android's debug key, so they install without setting up signing.
2. Looks up the Firebase app ID of the package with the Firebase CLI. The app is registered by [firebase-app](https://codifycli.com/resources/firebase-app).
3. Uploads it with the last commit message as release notes. Your testers get an email with a link to install it.

The plugin uses the [firebase-auth](https://codifycli.com/resources/firebase-auth) login from the Firebase CLI.

```json
[
  {
    "type": "fastlane-project",
    "directory": "~/projects/notes",
    "flutter": true,
    "ios": { "bundleId": "com.yourname.notes", "teamId": "AB12CD34EF" },
    "android": {
      "packageName": "com.yourname.notes",
      "firebaseProjectId": "yourname-notes",
      "testers": ["you@example.com", "friend@example.com"]
    }
  }
]
```

Run a lane with [fastlane-lane](https://codifycli.com/resources/fastlane-lane), or yourself:

```sh
cd ~/projects/notes/ios && bundle exec fastlane ios testflight
cd ~/projects/notes/android && bundle exec fastlane android firebase
```

It rewrites the block if you change `ios` or `android`. If the Fastfile already contains a lane called `testflight` or `firebase`, the apply stops and asks you to rename yours because fastlane cannot load two lanes with one name.

## Destroying

Removes Codify's blocks from the three files and deletes a file when nothing of yours is left in it (with `Gemfile.lock` for the Gemfile). Your own lanes, gems and plugins stay.

## Notes

- The iOS lane runs on a Mac with Xcode. Set the team ID from Membership details on [developer.apple.com/account](https://developer.apple.com/account).
- If the TestFlight build says "Missing Compliance" (projects with their own Info.plist file), answer the encryption question once in App Store Connect, or add `ITSAppUsesNonExemptEncryption` = NO to the Info.plist.
- For release builds on Android, add a signing config to `app/build.gradle.kts` and set `buildType` to release.
