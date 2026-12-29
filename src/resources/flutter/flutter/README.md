# flutter

[Flutter](https://flutter.dev) is Google's framework for building iOS, Android, web and desktop apps from one Dart codebase. The Flutter SDK includes Dart. Building for a platform also needs that platform's tools: Xcode for iOS, the Android SDK for Android.

This resource makes sure a Flutter SDK that fits is installed. It doesn't install Xcode, Android Studio or the Android SDK: see the related resources below.

## How it works

Before the plan, Codify works through these steps and stops at the first one that applies:

1. It runs `flutter --version` in a new shell. When that version fits, nothing is installed, whatever put it there.
2. Your config declares a [mise-tool](https://codifycli.com/resources/mise-tool) for `flutter`. The version is added to it.
3. mise already has a version that fits. Nothing is installed.
4. Otherwise it's installed with mise (`mise use -g flutter@<version>`), and mise itself first when you don't have it.

```json
[
  { "type": "flutter", "version": "3.24" }
]
```

`version` takes a release (`3.24`, or a partial one) or a keyword. `current`, the default, accepts any Flutter and installs the newest release when there is none. `latest` follows new releases: mise decides what the newest release is. Ranges like `>=3.24` aren't accepted: mise only installs releases.

## Destroying

`codify uninstall flutter` lists the Flutter versions in mise, and you pick the ones to remove. A Flutter installed another way, and mise itself, stay.

## Notes

- `flutter` needs a Codify CLI that resolves virtual resources. Older versions stop with an error asking you to update.
- The first `flutter` command after installing downloads more of the SDK, so it can take a while.
- For apps, look at [android-studio](https://codifycli.com/resources/android-studio) and [xcodes](https://codifycli.com/resources/xcodes).
