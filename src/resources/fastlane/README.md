# fastlane

[fastlane](https://fastlane.tools) automates shipping iOS and Android apps. The steps of a release (building, signing, uploading to TestFlight or Google Play, taking screenshots, sending a build to testers) become lanes in a `Fastfile` that you run with one command, like `fastlane ios beta`. It's written in Ruby and is the tool most mobile teams and CI services use for this.

This resource installs the `fastlane` command. Part of the [fastlane group](https://codifycli.com/resources/groups/fastlane).

## How it works

On macOS Codify installs the `fastlane` Homebrew formula, which brings its own Ruby. On Linux there's no package for it, so Codify runs `gem install fastlane` with the Ruby your shell uses, which has to be 3.3 or newer. Install one with [rbenv](https://codifycli.com/resources/rbenv) first:

```json
[
  { "type": "rbenv", "rubyVersions": ["latest"], "global": "latest" },
  { "type": "fastlane", "dependsOn": ["rbenv"] }
]
```

fastlane's own advice is to pin it per project with Bundler (a `Gemfile` and `bundle exec fastlane`), so everyone on the team and the CI server run the same version. [fastlane-project](https://codifycli.com/resources/fastlane-project) sets that up, and [fastlane-lane](https://codifycli.com/resources/fastlane-lane) runs lanes with it. Use this resource for the command itself: to try `fastlane init`, or run lanes in projects without a Gemfile.

## Destroying

Uninstalls the Homebrew formula on macOS, or the gem and its `fastlane` command on Linux.

## Notes

- On Linux fastlane is mostly useful for Android: iOS builds need Xcode, which only runs on macOS.
