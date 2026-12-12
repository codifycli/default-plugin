# flutter-app

[Flutter](https://flutter.dev) is Google's toolkit for building iPhone, Android, web and desktop apps from one codebase in the Dart language. `flutter create` makes a new app with the native projects for each platform already set up.

This resource creates a new Flutter app with `flutter create`.

## How it works

Codify runs `flutter create` in the folder's parent, with every option given as a flag so it never waits for an answer. The folder name becomes the Dart package name, so it has to be lowercase letters, numbers and underscores. The app's IDs are `<org>.<folder name>`: `com.yourname.notes` on Android and iOS, and for a folder like `my_notes`, `com.yourname.my_notes` on Android and `com.yourname.myNotes` on iOS.

- By default you get Flutter's counter app, which shows how widgets and state work.
- `empty` gives a bare app with one Hello World screen.
- `platforms` limits the native projects created (all of them by default).

```json
[
  {
    "type": "flutter-app",
    "directory": "~/projects/notes",
    "org": "com.yourname",
    "platforms": ["ios", "android"]
  }
]
```

Run it with `cd ~/projects/notes && flutter run`. New Flutter apps sign Android release builds with the debug key, so `flutter build apk --release` works without setting up signing, which is what the [fastlane-project](https://codifycli.com/resources/fastlane-project) Android lane uses.

The resource only creates the app: once the folder exists, nothing is changed again.

## Destroying

Does nothing. The app is your work, so Codify never deletes it.

## Notes

- Install Flutter first: the `flutter` Homebrew cask on macOS, or the `flutter` snap on Linux.
