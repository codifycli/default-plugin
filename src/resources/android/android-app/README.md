# android-app

An Android app is a project of Kotlin files, resources and build scripts built with Gradle. Both Android Studio's New Project window and Google's [Android CLI](https://developer.android.com/tools/agents/android-cli) (`android create`) generate one using the same official templates.

It creates a new, empty app with Kotlin, Jetpack Compose and one screen, ready to build with `./gradlew` or open in Android Studio.

## How it works

Codify executes `android create` with your app name and package name (the `applicationId`, also used as the Kotlin package), and `minSdk` if you set it. The project includes the Gradle wrapper, so you only need a JDK to build it.

The template builds against the newest Android SDK platform, `compileSdk = 37`. Gradle searches for the platform as `android-37`, but Google only publishes the newest platforms with a minor version (`android-37.0`). To fix this, Codify installs the newest platform and adds `compileSdkMinor = 0` to `app/build.gradle.kts`. Otherwise, the first build fails with a missing platform.

```json
[
  { "type": "jenv", "add": ["21"], "global": "21" },
  { "type": "android-cli", "sdkPackages": ["platform-tools", "build-tools/37.0.0"] },
  {
    "type": "android-app",
    "directory": "~/projects/notes-android",
    "appName": "Notes",
    "applicationId": "com.yourname.notes"
  }
]
```

To build the app, run `cd ~/projects/notes-android && ./gradlew assembleDebug`, or open the folder in Android Studio.

This resource only creates the app, and doesn't do anything again once the folder exists. Use [firebase-app](https://codifycli.com/resources/firebase-app), [fastlane-project](https://codifycli.com/resources/fastlane-project) and [fastlane-lane](https://codifycli.com/resources/fastlane-lane) to send the app to testers.

## Destroying

Does nothing. Codify never deletes your app, as it is your work.

## Notes

- Gradle needs a JDK (17 or newer): [jenv](https://codifycli.com/resources/jenv) installs one.
- The Android CLI runs on Macs and on x86_64 Linux only.
- The package name is the app's ID on Google Play and in Firebase, so pick it carefully. It can't change once the app is published.
