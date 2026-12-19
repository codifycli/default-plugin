# android-app

Android apps are built with Gradle from a project of Kotlin files, resources and build scripts. Android Studio's New Project window makes one, and so does Google's [Android CLI](https://developer.android.com/tools/agents/android-cli) with `android create`, from the same official templates.

This resource creates a new, empty app that way: Kotlin, Jetpack Compose and one screen, ready to build with `./gradlew` or open in Android Studio.

## How it works

Codify runs `android create` with your app name and package name (the `applicationId`, also used as the Kotlin package), and `minSdk` when you set it. The project gets the Gradle wrapper, so nothing else has to be installed to build it except a JDK.

The template builds with the newest Android SDK platform as `compileSdk = 37`, which Gradle looks for as `android-37`. Google only publishes the newest platforms with a minor version (`android-37.0`), so Codify installs that one and adds `compileSdkMinor = 0` to `app/build.gradle.kts`. Without it, the first build stops at a missing platform.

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

Build it with `cd ~/projects/notes-android && ./gradlew assembleDebug`, or open the folder in Android Studio.

The resource only creates the app: once the folder exists, nothing is changed again. To send it to testers, add [firebase-app](https://codifycli.com/resources/firebase-app), [fastlane-project](https://codifycli.com/resources/fastlane-project) and [fastlane-lane](https://codifycli.com/resources/fastlane-lane).

## Destroying

Does nothing. The app is your work, so Codify never deletes it.

## Notes

- Gradle needs a JDK (17 or newer): [jenv](https://codifycli.com/resources/jenv) installs one.
- The Android CLI runs on Macs and on x86_64 Linux only.
- The package name is the app's ID on Google Play and in Firebase: pick it carefully, it can't change once the app is published.
