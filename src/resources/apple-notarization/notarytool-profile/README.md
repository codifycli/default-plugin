# notarytool-profile

Notarization is Apple's malware check for Mac software distributed outside the Mac App Store. You upload a signed app, disk image or installer with `xcrun notarytool submit`, Apple scans it, and macOS then opens it without warnings. notarytool needs your Apple credentials for every upload, and it can save them in the keychain under a profile name so you only pass `--keychain-profile`.

This resource saves that profile. Part of the [Apple notarization group](https://codifycli.com/resources/groups/apple-notarization).

## How it works

Codify checks the profile with `xcrun notarytool history --keychain-profile <profile>`. When Apple answers, the profile is there and works. When it's missing, or the password or key was revoked, Codify runs `xcrun notarytool store-credentials` with one of two kinds of credentials:

- **An Apple Account** (`appleId` and `teamId`). notarytool asks for an app-specific password in the terminal, so it never goes in your config. Make one at [account.apple.com](https://account.apple.com) under Sign-In and Security, App-Specific Passwords. Your normal Apple Account password doesn't work here.
- **An App Store Connect API key** (`keyPath`, `keyId` and, for a team key, `issuer`). Create it in App Store Connect under Users and Access, Integrations. Nothing is asked, which suits build machines. notarytool copies the key into the keychain, so you can delete the `.p8` file afterwards.

notarytool checks the credentials with Apple before saving them, so a typo fails the apply right away.

```json
[
  { "type": "notarytool-profile", "profile": "notarytool", "appleId": "ada@example.com", "teamId": "AB12CD34EF" }
]
```

Then notarize with:

```sh
xcrun notarytool submit MyApp.zip --keychain-profile notarytool --wait
```

notarytool can't show what a saved profile contains, so changing `appleId` or the key in the config doesn't update an existing profile. Destroy it first, or use a new profile name.

## Destroying

Deletes the profile's item from the keychain. If macOS stored it somewhere `security` can't reach, Codify tells you to delete it in Keychain Access (search for `com.apple.gke.notary.tool`).

## Notes

- notarytool comes with the Xcode Command Line Tools ([xcode-tools](https://codifycli.com/resources/xcode-tools)), which Codify adds when they're missing.
- The check runs against Apple's servers. Without a network connection the profile looks missing and is saved again.
- You also need a Developer ID certificate to sign what you notarize: [developer-id-certificate](https://codifycli.com/resources/developer-id-certificate).
