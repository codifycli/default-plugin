# android-studio

Installs [Android Studio](https://developer.android.com/studio), Google's IDE for Android development.

## How it works

Codify looks up the release in Google's list of Android Studio versions, downloads the build for your OS and CPU, and installs it into `directory`: `/Applications` on macOS (from the `.dmg`), `/opt` on Linux (from the `.tar.gz`).

Without `version`, the latest stable release is installed. Set `version` to install an older release, or a beta or canary build. Use the version string from the [Android Studio archive](https://developer.android.com/studio/archive):

```json
[
  { "type": "android-studio", "version": "2024.2.1.12" }
]
```

Destroying the resource deletes the application.

## Notes

- On first launch, Android Studio's setup wizard downloads the Android SDK. To manage the SDK, packages and emulators from your config instead, use [android-cli](../android-cli/README.md).
