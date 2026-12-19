Android apps are built with the Android SDK, a set of tools from Google: the libraries for each Android version, the build tools that turn your code into an app, and `adb`, which talks to phones and emulators. An emulator is a virtual Android phone that runs in a window on your computer, so you can test an app without a real device.

Most people get all this through Android Studio, Google's code editor for Android. You don't need it if you build with Flutter, React Native or from the terminal, and it's a big download.

This template installs the SDK and an emulator with Google's Android CLI, and Android Studio if you want it. It can also start you off with an app (one of Google's sample apps, an empty app or your own) and send it to your phone with Firebase App Distribution, which emails you a link to install each new build. It asks whether to install Android Studio, which emulator image matches your Mac's processor, which app to start with and whether to send it to your phone.

### Before you apply

To send the app to your phone you need a Google account (Gmail is fine) and an Android phone signed in with it. Your browser opens twice: once to sign in to Firebase, and once for a button Firebase only shows in its console.

### What it does

1. **Installs Android Studio** if you said yes (the default). Codify downloads the latest stable release from Google and puts it in `/Applications` on a Mac or `/opt` on Linux.

2. **Installs the Android CLI** (`android`), with Google's install script for your system. On Apple Silicon Macs that's:
   ```bash
   curl -fsSL https://dl.google.com/android/cli/latest/darwin_arm64/install.sh | bash
   ```
   Linux works on Intel and AMD processors only (`linux_x86_64`). On ARM Linux the apply stops at this step, and Codify warns you about it before you apply.

3. **Downloads the SDK**: the command line tools, `adb` and the other platform tools, the Android 36 and 37.2 platforms, build tools 36.1.0 and 37.0.0, and the emulator image you picked. The 37 tools are what Google's sample apps build with.
   ```bash
   android sdk install cmdline-tools/latest
   android sdk install platform-tools
   android sdk install platforms/android-36
   android sdk install platforms/android-37.2
   android sdk install build-tools/36.1.0
   android sdk install build-tools/37.0.0
   android sdk install system-images/android-36/google_apis_playstore/arm64-v8a
   ```
   On a Mac, pick the `arm64-v8a` image for Apple Silicon and `x86_64` for an Intel Mac. Linux always gets the `x86_64` image. The image includes the Play Store.

4. **Creates an emulator** from the `medium_phone` profile, a generic mid-sized phone.
   ```bash
   android emulator create medium_phone
   ```

5. **Installs Java 21** with jenv if you picked an app. Gradle, the tool that builds Android apps from the terminal, needs it (Android Studio brings its own).

6. **Sets up your app**, unless you picked None:
   - **JetNews, Jetchat or Reply** are Jetpack Compose samples from Google: a news reader, a chat app and an email app, written the way Google recommends. Codify downloads Google's sample repository, and the app is in a folder named after it.
     ```bash
     git clone https://github.com/android/compose-samples.git ~/projects/my-android-app
     ```
   - **Empty Compose app** is a new app with one screen, made by the Android CLI with your app name and package name. Codify also installs the Android platform it builds with and points the project at it.
     ```bash
     android create --name="My App" --application-id=com.yourname.myapp --namespace=com.yourname.myapp --output=~/projects/my-android-app
     ```
   - **Clone an existing app** downloads your repository with `git clone`.

7. **Signs in to Firebase** if you chose to send the app to your phone. Firebase is Google's service for app developers, free to start. Codify installs the Firebase CLI (Homebrew on a Mac, Google's standalone program in `~/.local/bin` on Linux) and runs `firebase login`, which asks two yes or no questions and then opens your browser.

8. **Creates the Firebase project** with the ID you gave (unless you already have it), registers your app in it, and opens the App Distribution page so you can click Get started, the one step Firebase keeps in the browser. A Google account new to Firebase also accepts Firebase's terms there once.
   ```bash
   firebase projects:create yourname-android-apps --display-name yourname-android-apps
   firebase apps:create ANDROID JetNews --package-name com.example.jetnews --project yourname-android-apps
   ```
   The samples keep Google's package names (`com.example.jetnews`), which is fine inside your own Firebase project.

9. **Adds fastlane to the app.** fastlane is the tool most mobile teams use to build and ship their apps. Codify sets up Ruby with rbenv (it uses the Ruby you already have from rbenv, or installs the newest release and makes it your default), then adds these to the app's folder, with fastlane installed by `bundle install`:
   - a `Gemfile` with fastlane, and `fastlane/Pluginfile` with the Firebase App Distribution plugin
   - a `fastlane/Fastfile` with an `android firebase` lane. It builds a debug APK (signed with Android's debug key, so it installs without any signing setup), looks up the app in Firebase, and uploads it with your email as the tester and the last commit message as release notes.

   Codify's part of each file sits between `# >>> codify fastlane-project >>>` lines, so lanes of your own stay.

10. **Sends a build to your phone** if you said yes to "Send a build now?". Firebase emails you an invite: open it on your phone, accept, and install the app. Answer yes again whenever you apply the template later to send your latest changes, or run it yourself:
    ```bash
    cd ~/projects/my-android-app/JetNews && bundle exec fastlane android firebase
    ```

Open a new terminal afterwards so `android`, `adb` and `java` are found. `adb devices` lists running emulators and connected phones.

### Uninstalling

`codify uninstall @codify/android-setup` asks what to remove. The SDK packages and the emulator this template added are ticked, and you can also remove the Android CLI itself. Android Studio is deleted from your Applications folder (or `/opt`). Codify's lines are taken out of the app's Gemfile and fastlane files, the Firebase CLI is logged out and removed, and Java and Ruby can be removed too. Your app and your Firebase project stay: delete the project in the Firebase console if you no longer want it.
