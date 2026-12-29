# app-store-connect-api-key

[App Store Connect](https://appstoreconnect.apple.com) is the website for managing Mac and iPhone apps on the App Store and sending builds to testers using TestFlight. Tools that upload builds or sign apps for you (fastlane, `xcodebuild`, CI services) can use an App Store Connect API key to log in: a small `.p8` file with two IDs. It doesn't need a password or 2FA code like your Apple ID, so a deploy can happen on its own.

Apple only lets you create this key on its website, so Codify opens the right page, tells you what to click, picks up the download and verifies the key with Apple before saving it. This resource is part of the [App Store Connect group](https://codifycli.com/resources/groups/app-store-connect).

## How it works

Codify opens Users and Access > Integrations in App Store Connect and prints the following steps in the terminal:

1. If there's no "Generate API Key" button, your team hasn't turned on API access yet. The Account Holder clicks Request Access and accepts the terms. Apple reviews the request, and the button appears once it's approved.
2. Under Team Keys, click Generate API Key. Pick the **Admin** role. Xcode needs it to sign your app in the cloud, and a key's role can't be changed later.
3. Click Download. Apple lets you download a key only once. Codify picks up `AuthKey_<KEY ID>.p8` from your Downloads folder, so the Key ID comes from the file name.
4. Copy the Issuer ID from the top of the page. Codify asks for it in the terminal.

Codify uses the key to call the App Store Connect API. If Apple rejects it (for example, a wrong Issuer ID or a team still awaiting approval) or its role is too low to manage bundle IDs, Codify tells you what's wrong and waits for you to fix it. If the key works, Codify moves it from Downloads to `~/.appstoreconnect/private_keys/AuthKey_<KEY ID>.p8` (where `xcodebuild` and `altool` also look for keys) and stores its IDs in `~/.appstoreconnect/codify-api-key.json` for the lanes [fastlane-project](https://codifycli.com/resources/fastlane-project) creates. Both files are readable only by you.

If you already have a key, point to it and add the Issuer ID to skip the question:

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

Codify checks the saved key with Apple on every plan. If the key is revoked, it will set it up again.

## Destroying

Deletes the saved key and its IDs from `~/.appstoreconnect`. The key will continue to work for anyone who has a copy until it's revoked in App Store Connect under Users and Access > Integrations.

## Notes

- You need a paid [Apple Developer Program](https://developer.apple.com/programs/enroll/) membership ($99 a year). Free accounts don't get App Store Connect.
- Only the Account Holder or an Admin can create team keys. Individual keys (under your profile) can't manage bundle IDs, so they don't work here.
- Back the `.p8` up somewhere safe, like a password manager. If you lose it, revoke it and make a new one.
- Apple's guide: [Creating API keys for App Store Connect API](https://developer.apple.com/documentation/appstoreconnectapi/creating-api-keys-for-app-store-connect-api).
