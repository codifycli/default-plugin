# ios-simulators

Xcode's iOS simulators run iPhone and iPad apps on a Mac. Each simulator is a device type (iPhone 16, iPad Air and so on) paired with an iOS version, and each iOS version needs its runtime downloaded first.

This resource creates the simulators your team tests on and downloads the runtimes they need. macOS only.

## How it works

Each entry in `simulators` is created with `xcrun simctl create` from a `name`, a `deviceType` and a `runtime`:

```json
[
  { "type": "xcodes", "os": ["macOS"], "xcodeVersions": ["latest"], "selected": "latest" },
  {
    "type": "ios-simulators",
    "os": ["macOS"],
    "simulators": [
      {
        "name": "iPhone 16 (iOS 18)",
        "deviceType": "com.apple.CoreSimulator.SimDeviceType.iPhone-16",
        "runtime": "com.apple.CoreSimulator.SimRuntime.iOS-18-2"
      },
      {
        "name": "iPad Air (iOS 17)",
        "deviceType": "com.apple.CoreSimulator.SimDeviceType.iPad-Air-11-inch-M2",
        "runtime": "com.apple.CoreSimulator.SimRuntime.iOS-17-5"
      }
    ]
  }
]
```

`xcrun simctl list devicetypes` and `xcrun simctl list runtimes` show the identifiers available on your machine. With `downloadRuntimes` (on by default), Codify downloads missing runtimes with `xcodebuild -downloadPlatform`. With `acceptLicense` (on by default), it accepts the Xcode license first if needed.

Removing a simulator from the list deletes it on the next apply. Simulators created in Xcode or with `simctl` stay.

## Destroying

Destroying deletes the declared simulators. Runtimes stay unless you set `destroyRuntimes`, which also deletes runtimes no other simulator uses. They're several gigabytes each and slow to download again.

## Notes

- Simulators need the full Xcode app, not only the Command Line Tools. Install it with [xcodes](https://codifycli.com/resources/xcodes).
