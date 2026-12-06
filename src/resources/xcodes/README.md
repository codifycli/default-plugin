# xcodes

[Xcode](https://developer.apple.com/xcode/) is Apple's IDE for building iPhone, iPad and Mac apps. [xcodes](https://github.com/XcodesOrg/xcodes) installs several Xcode versions side by side and switches between them, which the App Store can't do.

This resource installs xcodes, installs the Xcode versions you list and selects the active one, so everyone on a team builds with the same Xcode. macOS only.

## How it works

Codify installs xcodes with Homebrew, then installs each entry in `xcodeVersions` with `xcodes install`. Versions are written the way `xcodes list` shows them: `16.2`, or `16.3 Beta 2` for prereleases. The `latest` keyword tracks the newest release, and each apply installs it when a newer one is out (older installs are kept).

`selected` makes one installed version the active Xcode (`xcodes select`), so `xcodebuild` and the command-line tools use it. With `acceptLicense` (on by default), Codify also accepts the Xcode license so builds don't stop at the license prompt.

```json
[
  {
    "type": "xcodes",
    "os": ["macOS"],
    "xcodeVersions": ["latest", "15.4"],
    "selected": "15.4"
  }
]
```

Downloading Xcode requires an Apple Developer account. Without `appleId`, xcodes asks for your Apple ID during the first install and keeps it in the Keychain. For unattended installs, set `appleId` and `appleIdPassword`, ideally from saved secrets:

```json
[
  {
    "type": "xcodes",
    "os": ["macOS"],
    "xcodeVersions": ["16.2"],
    "appleId": "${{ secrets.user.APPLE_ID }}",
    "appleIdPassword": "${{ secrets.user.APPLE_ID_PASSWORD }}"
  }
]
```

Removing a version from the list uninstalls it on the next apply. Xcode versions you installed some other way stay.

## Destroying

`codify destroy xcodes` asks which Xcode versions to uninstall, or whether to remove xcodes itself.

## Notes

- Each Xcode version is 10 GB or more, and installing one takes a long time. Run `codify apply --verbose` to follow the progress.
- Simulators and their runtimes are managed by [ios-simulators](https://codifycli.com/resources/ios-simulators).
