# notarytool-profile

Notarization is Apple's malware check for Mac software distributed outside the Mac App Store. You upload a signed app, disk image or installer with `xcrun notarytool submit`, Apple scans it, and macOS then opens it without warnings. notarytool needs your Apple credentials for every upload, and it can save them in the keychain under a profile name so you only pass `--keychain-profile`.

Saves this profile. This is part of the [Apple notarization group](https://codifycli.com/resources/groups/apple-notarization).

## How it works

Codify runs `xcrun notarytool history --keychain-profile <profile>` to check the profile. If Apple responds, the profile exists and is valid. If the profile is missing or the key or password was revoked, Codify runs `xcrun notarytool store-credentials` with one of two kinds of credentials:

- **An Apple Account** (`appleId` and `teamId`). notarytool asks for an app-specific password in the terminal, so it never goes in your config. Make one at [account.apple.com](https://account.apple.com) under Sign-In and Security, App-Specific Passwords. Your normal Apple Account password doesn't work here.
- **An App Store Connect API key** (`keyPath`, `keyId` and, for a team key, `issuer`). Create it in App Store Connect under Users and Access, Integrations. Nothing is asked, which suits build machines. notarytool copies the key into the keychain, so you can delete the `.p8` file afterwards.

notarytool verifies the credentials with Apple before saving them, so a typo causes the apply to fail immediately.

```json
[
  { "type": "notarytool-profile", "profile": "notarytool", "appleId": "ada@example.com", "teamId": "AB12CD34EF" }
]
```

Then notarize with:

```sh
xcrun notarytool submit MyApp.zip --keychain-profile notarytool --wait
```

notarytool has no way to display what's in a saved profile, so if you change `appleId` or the key in the config, an existing profile won't be updated. You'll need to destroy it, or use a new profile name.

## Destroying

Deletes the profile's item from the keychain. If it was stored by macOS somewhere that `security` can't reach, Codify will tell you to delete it in Keychain Access (look for `com.apple.gke.notary.tool`).

## Notes

- notarytool comes with the Xcode Command Line Tools ([xcode-tools](https://codifycli.com/resources/xcode-tools)), which Codify adds when they're missing.
- The check runs against Apple's servers. Without a network connection the profile looks missing and is saved again.
- You also need a Developer ID certificate to sign what you notarize: [developer-id-certificate](https://codifycli.com/resources/developer-id-certificate).
