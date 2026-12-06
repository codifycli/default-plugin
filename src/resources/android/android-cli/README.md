# android-cli

The [Android CLI](https://developer.android.com/tools/agents/android-cli) (`android`) is Google's command line tool for the Android SDK. It downloads SDK packages such as platforms, build tools and system images, and creates emulators, so you can build and run Android apps without opening Android Studio.

This resource installs the CLI and uses it to install the SDK packages and emulators you list. It's a good fit for CI machines and for developers who build Android apps from the terminal.

## How it works

Codify runs Google's install script for your OS and CPU. Linux is supported on x86_64 only. Then:

- `sdkPackages` are installed with `android sdk install`. Use the package paths the SDK uses, for example `platforms/android-35`, `build-tools/35.0.0` or `platform-tools`.
- `emulators` are created as Android Virtual Devices with `android emulator create` from a profile name. `android emulator create --list-profiles` lists them.
- `sdkPath` sets where the SDK lives, written to `~/.androidrc`.

```json
[
  {
    "type": "android-cli",
    "sdkPackages": [
      "platform-tools",
      "platforms/android-35",
      "build-tools/35.0.0",
      "system-images/android-35/google_apis_playstore/arm64-v8a"
    ],
    "emulators": ["pixel_9"]
  }
]
```

Removing a package or an emulator from its list removes it on the next apply.

## Destroying

`codify destroy android-cli` asks which packages and emulators to remove, or whether to remove the CLI itself.

## Notes

- Emulators need a system image for the same API level, like the `system-images/...` package above. Pick `arm64-v8a` images on Apple silicon and `x86_64` elsewhere.
