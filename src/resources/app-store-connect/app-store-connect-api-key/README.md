# app-store-connect-api-key

[App Store Connect](https://appstoreconnect.apple.com) is where you manage iPhone and Mac apps on the App Store and send builds to testers with TestFlight. Tools that upload builds or sign apps for you (fastlane, `xcodebuild`, CI services) log in with an App Store Connect API key: a small `.p8` file plus two IDs. Unlike your Apple ID it never asks for a password or a 2FA code, which is what lets a deploy run on its own.

This resource gets you that key. Apple only lets you create it on the website, so Codify opens the right page, tells you what to click, picks up the download and checks the key with Apple before saving it. Part of the [App Store Connect group](https://codifycli.com/resources/groups/app-store-connect).

## How it works

Codify opens Users and Access > Integrations in App Store Connect and shows these steps in the terminal:

1. If there's no "Generate API Key" button, your team hasn't turned on API access yet. The Account Holder clicks Request Access and accepts the terms. Apple reviews the request; the button appears once it's approved.
2. Under Team Keys, click Generate API Key. Pick the **Admin** role: Xcode needs it to sign your app in the cloud, and a key's role can't be changed later.
3. Click Download. Apple lets you download a key only once. Codify picks up `AuthKey_<KEY ID>.p8` from your Downloads folder, so the Key ID comes from the file name.
4. Copy the Issuer ID from the top of the page. Codify asks for it in the terminal.

Codify then calls the App Store Connect API with the key. If Apple refuses it (a wrong Issuer ID, a team still waiting for approval) or its role is too low to manage bundle IDs, it says what's wrong and waits for you to fix it. A working key is moved out of Downloads to `~/.appstoreconnect/private_keys/AuthKey_<KEY ID>.p8`, where `xcodebuild` and `altool` also look for keys, and its IDs are written to `~/.appstoreconnect/codify-api-key.json` for the lanes [fastlane-project](https://codifycli.com/resources/fastlane-project) creates. Both files are readable only by you.

Already have a key? Point to it, and add the Issuer ID to skip the question:

```json
[
  {
    "type": "app-store-connect-api-key",
    "os": ["macOS"],
    "keyPath": "~/Downloads/AuthKey_AB12CD34EF.p8",
    "issuerId": "57246542-96fe-1a63-e053-0824d011072a"
  }
]
```

On every plan Codify checks the saved key with Apple. A revoked key is set up again.

## Destroying

Deletes the saved key and its IDs from `~/.appstoreconnect`. The key keeps working for anyone who has a copy until you revoke it in App Store Connect under Users and Access > Integrations.

## Notes

- You need a paid [Apple Developer Program](https://developer.apple.com/programs/enroll/) membership ($99 a year). Free accounts don't get App Store Connect.
- Only the Account Holder or an Admin can create team keys. Individual keys (under your profile) can't manage bundle IDs, so they don't work here.
- Back the `.p8` up somewhere safe, like a password manager. If you lose it, revoke it and make a new one.
- Apple's guide: [Creating API keys for App Store Connect API](https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api).
