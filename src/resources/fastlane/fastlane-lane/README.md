# fastlane-lane

[fastlane](https://fastlane.tools) lanes are the steps of a release written down once: `ios testflight` builds an iPhone app and uploads it to TestFlight, `android firebase` sends an Android build to testers. Running one is a single command in the project.

This resource runs a lane for you, the first time you apply, and again on every apply when you set `redeploy`. It's how a template ends with your app on your testers' phones. Part of the [fastlane group](https://codifycli.com/resources/groups/fastlane).

## How it works

Codify runs `bundle exec fastlane <lane>` in the project, or plain `fastlane` when the project has no Gemfile. For a Flutter project you can give the project folder: a lane that starts with `ios` or `android` runs in that subfolder when fastlane lives there. The run is interactive, so you see fastlane's output and can answer if something asks (a keychain password, for example).

```json
[
  { "type": "fastlane-lane", "directory": "~/projects/notes", "lane": "ios testflight", "redeploy": true },
  { "type": "fastlane-lane", "directory": "~/projects/notes", "lane": "android firebase" }
]
```

A lane has nothing Codify can check afterwards, so Codify remembers that it ran (in `~/.codify/fastlane-lanes`). Without `redeploy` it runs once. With it, every apply runs it again, which is how you ship your latest changes. The lane needs Ruby 3.3 or newer.

fastlane runs with its update check, changelog and docs generation turned off, and with the UTF-8 locale it needs.

## Destroying

Forgets that the lane ran, so the next apply runs it again. Builds that were uploaded stay where they are.

## Notes

- Add the lanes with [fastlane-project](https://codifycli.com/resources/fastlane-project), or bring your own: any lane in the project's Fastfile works.
- iOS lanes need Xcode on a Mac.
