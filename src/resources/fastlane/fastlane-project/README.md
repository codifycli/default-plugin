# fastlane-project

[fastlane](https://fastlane.tools) automates shipping mobile apps: building, signing and uploading become lanes in a `fastlane/Fastfile` that you run with one command. Setting it up by hand means `fastlane init`, a Gemfile, plugins, and learning how Xcode signing and the upload actions fit together.

This resource adds fastlane to an iOS, Android or Flutter project with two lanes that put your app on testers' phones, so the first deploy works without writing any Ruby. Part of the [fastlane group](https://codifycli.com/resources/groups/fastlane).

## How it works

Codify writes these files in the project (or, for a Flutter project, in its `ios/` and `android/` folders), each with a block marked `codify fastlane-project`. Anything outside the block is yours and is never changed:

- `Gemfile`: fastlane, and the line that loads plugins. Codify skips what's already there.
- `fastlane/Pluginfile`: the Firebase App Distribution plugin, for the Android lane.
- `fastlane/Fastfile`: the lanes below.

Then it runs `bundle install`, which writes `Gemfile.lock`. Commit all of them: your team and CI then run the same fastlane. Ruby 3.3 or newer is needed; the apply stops with a hint when the project's Ruby is older (macOS comes with 2.6).

**`ios testflight`** (with `ios`) builds the app and uploads it to TestFlight:

1. Logs in to App Store Connect with the key from [app-store-connect-api-key](https://codifycli.com/resources/app-store-connect-api-key). No Apple ID password or 2FA.
2. Asks TestFlight for the newest build number of the app and uses the next one. Every upload needs a higher number.
3. Turns on automatic signing with your team and sets the bundle ID on the app target. Xcode then makes the certificate and provisioning profile itself (cloud signing, which is why the key needs the Admin role).
4. Builds and exports for the App Store with `build_app`, and uploads with `upload_to_testflight`. It doesn't wait for Apple to process the build, which takes 5 to 30 minutes; TestFlight emails you when it's ready.

It also marks the app as using only standard encryption, so the build isn't held for the export compliance question. For Flutter it runs `flutter build ios --config-only` first, which sets the build number and installs CocoaPods.

**`android firebase`** (with `android`) builds an APK and sends it to your testers with [Firebase App Distribution](https://firebase.google.com/docs/app-distribution):

1. Builds `:app:assembleDebug`, or `flutter build apk --release` for Flutter. Both are signed with Android's debug key, so they install without setting up signing.
2. Looks up the Firebase app ID of the package with the Firebase CLI. The app is registered by [firebase-app](https://codifycli.com/resources/firebase-app).
3. Uploads it with the last commit message as release notes. Your testers get an email with a link to install it.

The plugin uses the Firebase CLI's login from [firebase-auth](https://codifycli.com/resources/firebase-auth).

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

Changing `ios` or `android` rewrites the block. If your Fastfile already has a lane called `testflight` or `firebase`, the apply stops and asks you to rename yours: fastlane can't load two lanes with one name.

## Destroying

Removes Codify's blocks from the three files and deletes a file when nothing of yours is left in it (with `Gemfile.lock` for the Gemfile). Your own lanes, gems and plugins stay.

## Notes

- The iOS lane runs on a Mac with Xcode. Set the team ID from Membership details on [developer.apple.com/account](https://developer.apple.com/account).
- If the TestFlight build says "Missing Compliance" (projects with their own Info.plist file), answer the encryption question once in App Store Connect, or add `ITSAppUsesNonExemptEncryption` = NO to the Info.plist.
- For release builds on Android, add a signing config to `app/build.gradle.kts` and set `buildType` to release.
