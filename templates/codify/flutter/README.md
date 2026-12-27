Flutter is Google's app development toolkit. You write your app once, in Dart, Flutter's programming language, and the same code runs on iPhone, Android, the web and desktop computers. The `flutter` command for creating, running and building apps is part of the Flutter SDK.

You still need to have tools for each platform. To create Android apps, you need the Android SDK and an emulator (a virtual phone on your screen). For iPhone apps, you need Xcode and CocoaPods on a Mac.

This template installs Flutter and (unless you say no) the Android tools. It can create a starter app for you (your own, an empty app, the counter app or Flutter's Compass sample) and distribute it to your phones: iPhone builds via TestFlight, Apple's app for test builds, and Android builds via Firebase App Distribution, which emails you a link to install each build. It also asks about a web browser, an AI coding agent (defaults to Claude Code), a code editor (Cursor or VS Code) and GitHub and Git.

### Before you apply

To send Android builds, you need a Google account (Gmail is fine). To use TestFlight, you need a Mac, Xcode from the App Store and a paid [Apple Developer Program](https://developer.apple.com/programs/enroll/) membership ($99 a year), as the Account Holder or an Admin. You'll also need your Team ID (Membership details on [developer.apple.com/account](https://developer.apple.com/account)).

### What it does

1. **Installs Flutter.** On a Mac it comes from Homebrew, along with CocoaPods, which iOS projects use to download their libraries.
   ```bash
   brew install --cask flutter
   brew install cocoapods
   ```
   On Debian and Ubuntu, Codify first installs the packages Flutter needs to build Linux desktop apps, then installs Flutter from the Snap Store. `--classic` lets it use the rest of the system like a normal program.
   ```bash
   sudo apt-get install -y curl git unzip xz-utils zip clang cmake ninja-build pkg-config libgtk-3-dev
   sudo snap install flutter --classic
   ```

2. **Sets up Android** if you kept the default yes, by running the [Android development](https://codifycli.com/templates/codify/android-setup) template. It installs the Android SDK and a phone emulator, asks which emulator image fits your Mac (Apple silicon or Intel), and installs Android Studio only if you asked for it here. Google's Android tools don't run on ARM Linux, so say no to Android there.

3. **Sets up your app**, unless you picked None:
   - **Compass** is Flutter's travel planner sample: several screens, navigation and tests, written the way the Flutter team recommends. Codify downloads Flutter's samples repository, and the app is in `compass_app/app`.
     ```bash
     git clone https://github.com/flutter/samples.git ~/projects/flutter-app
     ```
   - **Counter app** and **Empty app** are new apps made by `flutter create`, in a folder named after the project. The app's Android package is your reverse domain plus the project name (`com.yourname.my_app`).
     ```bash
     cd ~/projects && flutter create --org com.yourname --project-name my_app my_app
     ```
     The empty app adds `--empty`.
   - **Clone an existing app** downloads your repository with `git clone`.

4. **Signs in to Firebase and creates the project** if you chose to send Android builds. Firebase is Google's service for app developers, free to start. Codify installs Java 21 for the Android build and the Firebase CLI, runs `firebase login` (two yes or no questions, then your browser opens), creates the project with the ID you gave unless you already have it, and registers the app. It then opens the App Distribution page so you can click Get started, the one step Firebase keeps in its console.
   ```bash
   firebase projects:create yourname-flutter-apps --display-name yourname-flutter-apps
   firebase apps:create ANDROID com.example.compass_app --package-name com.example.compass_app --project yourname-flutter-apps
   ```

5. **Creates an App Store Connect API key and the app** if you chose TestFlight (Mac only). App Store Connect is Apple's website for your apps. Apple keeps both steps in the browser, so Codify opens the pages and tells you what to click: generate a team key with the Admin role and download it (Codify picks it up from Downloads, asks for the Issuer ID, checks it with Apple and moves it to `~/.appstoreconnect/private_keys`), then create the app with the bundle ID Codify registers for you.

6. **Adds fastlane to the app** if you chose either one. fastlane is the tool most mobile teams use to build and ship their apps. Codify sets up Ruby with rbenv (it uses the Ruby you already have from rbenv, or installs the newest release and makes it your default) and adds a `Gemfile` and `fastlane` folder to the app's `android` and `ios` folders, then runs `bundle install`:
   - `android firebase` builds the release APK with `flutter build apk --release` (new Flutter apps sign it with Android's debug key) and uploads it with your email as the tester.
   - `ios testflight` asks TestFlight for the next build number, runs `flutter build ios --config-only`, turns on automatic signing with your team and bundle ID, builds the app and uploads it.

   Codify writes its part of each file between `# >>> codify fastlane-project >>>` lines, so your own lanes are preserved.

7. **Sends a build** if you said yes to "Send a build now?". Firebase emails you an invite to open on your Android phone. Apple processes the iPhone build in 5 to 30 minutes. Add yourself to an Internal Testing group under the app's TestFlight tab in App Store Connect and accept the invite in the TestFlight app. Answer yes again whenever you apply the template later to send your latest changes, or run the lanes yourself:
   ```bash
   cd ~/projects/flutter-app/compass_app/app/android && bundle exec fastlane android firebase
   cd ~/projects/flutter-app/compass_app/app/ios && bundle exec fastlane ios testflight
   ```

8. **Sets up Git and GitHub** if you said yes, with the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email and adds an SSH key to your GitHub account.

9. **Installs your code editor** if you picked one, with the Flutter and Dart extensions. A few Dart settings go into the editor's `settings.json`, so files are formatted each time you save. Cursor uses the same commands with `cursor` in place of `code`.
   ```bash
   code --install-extension Dart-Code.flutter
   code --install-extension Dart-Code.dart-code
   ```
   ```json
   "[dart]": {
     "editor.formatOnSave": true,
     "editor.selectionHighlight": false,
     "editor.suggestSelection": "first",
     "editor.tabCompletion": "onlySnippets",
     "editor.wordBasedSuggestions": "off"
   }
   ```

10. **Installs Claude Code**, unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and change it for you. The official installers put the command in `~/.local/bin` (`~` is your home folder).
    ```bash
    curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
    curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
    ```

11. **Installs Chrome, Firefox or Brave** if you picked a browser, using the [browser](https://codifycli.com/templates/codify/browser) template. `flutter run -d chrome` runs your app in Chrome.

Once it finishes, open a new terminal and run `flutter doctor` to list anything missing for each platform. For example, you'll need Xcode from the App Store to build iPhone apps, and this template doesn't install it.

### Uninstalling

`codify uninstall @codify/flutter` asks you which packages to remove and preselects the ones that this template installed: Flutter and CocoaPods on a Mac, or the Flutter snap and the apt packages on Linux. You should untick `git` and `curl` if you use them for other things on your computer. It also uninstalls the Android tools, editor, AI agent and browser if you set them up. It removes Codify's lines from your app's Gemfiles and fastlane files, logs out and removes the Firebase CLI, and deletes the saved App Store Connect key from your Mac (it remains valid until you revoke it in App Store Connect). It leaves your app, your Firebase project and your app in App Store Connect.
