# firebase-cli

[Firebase](https://firebase.google.com) is Google's platform for app developers: databases, sign in, hosting, crash reports and App Distribution, which sends test builds of your app to testers by email. The Firebase CLI (`firebase`) manages all of it from the terminal: creating projects and apps, deploying hosting and functions, uploading builds to testers.

This resource installs the CLI. Part of the [Firebase group](https://codifycli.com/resources/groups/firebase).

## How it works

On macOS Codify installs the `firebase-cli` Homebrew formula. On Linux it downloads Google's standalone binary (Node.js is built in) to `~/.local/bin/firebase` and adds that folder to your PATH. Google only builds that binary for x86_64: on an ARM Linux machine the apply stops and suggests `npm install -g firebase-tools` instead.

```json
[
  { "type": "firebase-cli" },
  { "type": "firebase-auth" }
]
```

Log in with [firebase-auth](https://codifycli.com/resources/firebase-auth).

## Destroying

Uninstalls the formula on macOS and deletes `~/.local/bin/firebase` on Linux. Your login in `~/.config/configstore/firebase-tools.json` stays: run `firebase logout` first to remove it.
