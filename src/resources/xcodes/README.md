# xcodes

Installs [xcodes](https://github.com/XcodesOrg/xcodes) and uses it to install the full Xcode versions you list and select the active one. Use it so everyone on an iOS or macOS team builds with the same Xcode. macOS only.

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

Removing a version from the list uninstalls it on the next apply. Versions you installed yourself and never listed are left alone.

## Destroying

`codify destroy xcodes` asks which Xcode versions to uninstall, or whether to remove xcodes itself.

## Notes

- Each Xcode version is 10 GB or more, and installing one takes a long time. Run `codify apply --verbose` to follow the progress.
- Simulators and their runtimes are managed by [ios-simulators](../ios/ios-simulator/README.md).
