Xcode is Apple's free app for developing apps for iPhone, iPad and Mac. It contains the iOS SDK, the Swift compiler and the simulators, virtual iPhones that run in a window on your Mac, so you can test without a real device. It only runs on macOS, so this template does nothing on Linux.

Apple updates the App Store version of Xcode whenever it feels like it, and that can break a build in the middle of a project. xcodes is a small tool to install and switch between versions of Xcode, side by side, so you can decide when to move.

This template uses xcodes to install Xcode 27.2, an iPhone 17 Pro simulator, the usual iOS command line tools and Ruby. It can start you off with an app (your own, an empty app or a small notes app) and send it to TestFlight, Apple's app for installing test builds on your iPhone. It asks which app to start with, whether to use TestFlight, whether to set up Git and GitHub, which AI coding agent you want (by default Claude Code) and whether to add a few shell aliases.

### Before you apply

You'll need your Apple ID and about 20 GB of free disk space. The first time xcodes downloads Xcode, it will ask you to sign in to your Apple Developer account, and the download can take half an hour or more.

To use TestFlight, you'll need a paid [Apple Developer Program](https://developer.apple.com/programs/enroll/) membership ($99 a year) and you must be its Account Holder or an Admin. You'll need your Team ID, which you can find under Membership details on [developer.apple.com/account](https://developer.apple.com/account).

### What it does

1. **Install the command line tools** from Homebrew: SwiftLint (finds style problems in Swift code), SwiftFormat (formats it), XcodeGen (creates Xcode projects from a YAML file) and CocoaPods (downloads an app's libraries). `libyaml` is needed to build Ruby in step 3.
   ```bash
   brew install swiftlint swiftformat xcodegen cocoapods libyaml
   ```

2. **Xcode 27.2 goes in next**, and Codify makes it the active one, so `xcodebuild` and the other developer tools use it. Codify also accepts the Xcode license so builds don't stop to ask. The version is fixed because Xcode can only download the iOS runtime that came with it, and the simulator in step 4 uses that runtime. Other Xcode versions you install stay, but applying the template again makes 27.2 the active one.
   ```bash
   brew install xcodes
   xcodes install 27.2
   xcodes select 27.2
   sudo xcodebuild -license accept
   ```

3. **Set up Ruby** with rbenv. If you already have a Ruby from rbenv, Codify uses it and leaves your default alone (with no default set, the newest one you have becomes it). Otherwise it installs the newest release and makes it your default. fastlane, which builds and uploads the app in step 8, is a Ruby program. Codify adds `eval "$(rbenv init -)"` to your shell's startup file (`~/.zshrc` on most Macs, `~` being your home folder) so new terminals use it.
   ```bash
   brew install rbenv ruby-build
   rbenv install <newest version>   # only when rbenv has no Ruby yet
   rbenv global <newest version>    # only when no default is set
   ```

4. **Create an iPhone 17 Pro simulator** running iOS 27.2. If that iOS version isn't on your Mac yet, Codify downloads it first.
   ```bash
   xcodebuild -downloadPlatform iOS
   xcrun simctl create "iPhone 17 Pro" com.apple.CoreSimulator.SimDeviceType.iPhone-17-Pro com.apple.CoreSimulator.SimRuntime.iOS-27-2
   ```

5. **Set up your app**, unless you picked None:
   - **Notes app** is a small SwiftUI app: a list of notes saved on the phone with SwiftData, and an editor. **Empty app** is one screen to start from. Codify writes the Swift files, a placeholder app icon and an XcodeGen `project.yml` with your app name and bundle ID (and your team, if you use TestFlight), then makes the Xcode project. The app is ready for TestFlight as it is: it has a launch screen, automatic signing, and the answer to Apple's encryption question (`ITSAppUsesNonExemptEncryption` = NO).
     ```bash
     cd ~/projects/my-ios-app && xcodegen generate
     ```
   - **Clone an existing app** downloads your repository.
     ```bash
     git clone https://github.com/you/ios-app.git ~/projects/my-ios-app
     ```

Steps 6 to 9 only apply if you decided to send the app to TestFlight.

6. **Create an App Store Connect API key.** App Store Connect is Apple's website for your apps, and the key lets fastlane and Xcode upload builds without your password or a 2FA code. Apple only lets you create it on the website, so Codify opens Users and Access > Integrations and shows you what to click: generate a team key with the Admin role (Xcode needs it to sign the app) and download it. Codify picks up `AuthKey_<KEY ID>.p8` from your Downloads folder, asks for the Issuer ID shown on that page, checks the key with Apple and moves it to `~/.appstoreconnect/private_keys`. Apple only lets you download a key once, so back it up.

7. **Register the app in App Store Connect.** Codify registers your bundle ID with Apple through the API, then opens the Apps page and walks you through New App: iOS, the name you gave, your language, the bundle ID and a SKU. It waits until Apple has the app.

8. **Add fastlane to the app.** fastlane is the tool most iOS teams use to build and release apps. Codify adds a `Gemfile` with fastlane and a `fastlane/Fastfile` with an `ios testflight` lane, and installs fastlane with `bundle install`. The lane asks TestFlight for the newest build number and uses the next one, turns on automatic signing with your team and bundle ID (Xcode makes the certificate and profile itself with the API key), builds the app and uploads it. Codify's part of each file sits between `# >>> codify fastlane-project >>>` lines, so lanes of your own stay.

9. **Upload a build** if you said yes to "Upload a build now?". Apple processes it in 5 to 30 minutes and emails you. To install it, add yourself to an Internal Testing group under your app's TestFlight tab in App Store Connect, then accept the invite in the TestFlight app on your iPhone. Answer yes again whenever you apply the template later to upload your latest changes, or run it yourself:
   ```bash
   cd ~/projects/my-ios-app && bundle exec fastlane ios testflight
   ```

10. **Git and GitHub come next** if you said yes, using the [Git + GitHub setup](https://codifycli.com/templates/codify/github) template. It asks for your name and email and adds an SSH key to your GitHub account.

11. **Claude Code is installed** unless you chose Codex or None. Both are AI agents that run in your terminal, read your code and change it for you.
    ```bash
    curl -fsSL https://claude.ai/install.sh | bash        # Claude Code
    curl -fsSL https://chatgpt.com/codex/install.sh | sh  # Codex
    ```

12. **Shell aliases get added** if you asked for them: `sim-ios` starts the simulator, `xo` opens the current folder in Xcode and `podi` runs `pod install`.

### Uninstalling

When you run `codify uninstall @codify/ios-development`, Codify shows a list of Ruby versions, Xcode versions and Homebrew packages to remove, with the ones installed by this template pre-selected. Removing Xcode saves the most space. Xcode's simulator is deleted, but the iOS runtime used by the simulator is not (it takes up several GB, and you can delete it from Xcode's settings). The Git and GitHub setup is removed if you added it, as are the aliases and the AI agent. Codify's lines are removed from your app's Gemfile and Fastfile, and the saved API key is deleted from `~/.appstoreconnect`. The API key remains valid until you revoke it in App Store Connect, and the app remains in App Store Connect. Your app's folder is never deleted.
