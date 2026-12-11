# developer-id-certificate

A Developer ID certificate is what Apple gives paying developers to sign Mac software they distribute themselves, outside the Mac App Store. macOS shows a scary "can't be opened" dialog for apps that aren't signed with one (and notarized). There are two kinds: "Developer ID Application" signs apps, command line tools and disk images, and "Developer ID Installer" signs `.pkg` installers.

Getting one by hand takes a trip through Keychain Access, the Apple Developer site and back. This resource does the parts that can be scripted and tells you exactly what to click for the rest. Part of the [Apple notarization group](https://codifycli.com/resources/groups/apple-notarization).

## How it works

Codify first looks for a valid identity with `security find-identity -v`. If your keychain already has a Developer ID certificate of that type (and of `teamId`, when set), nothing happens.

Otherwise it:

1. Creates a private key and a certificate signing request with `openssl` in `~/.codify/developer-id/<type>/`. The name in the request is your full name on the Mac unless you set `commonName`.
2. Opens the certificates page of the Apple Developer site and selects the signing request in Finder.
3. Waits while you pick the certificate type, upload the request and click Download.
4. Finds the new `.cer` in `~/Downloads` and checks it was made from this key. If it wasn't (an older download, the wrong request), it says so and waits again.
5. Downloads Apple's Developer ID intermediate certificate, which macOS needs to trust yours, and imports the key and both certificates into your login keychain. `codesign`, `productsign` and `productbuild` may use the key without asking.
6. Deletes the private key file. The key now only lives in your keychain.

If you stop the apply half way, the key and request stay in `~/.codify/developer-id/` and the next apply reuses them, so a certificate you already downloaded still matches.

```json
[
  { "type": "developer-id-certificate", "certificateType": "application", "teamId": "AB12CD34EF" },
  { "type": "developer-id-certificate", "certificateType": "installer", "teamId": "AB12CD34EF" }
]
```

## Destroying

Destroying does nothing. Deleting the identity would throw away a private key that can't be recovered, and revoking a certificate is done on the Apple Developer site. Remove it in Keychain Access if you really want it gone.

## Notes

- Only the Account Holder of a team can create Developer ID certificates. Apple allows a limited number of them per team, so reuse one across your Macs: export it from Keychain Access (My Certificates, right click, Export) as a `.p12` and import it on the other Mac.
- Back up the exported `.p12` somewhere safe. Losing the key means making a new certificate.
- To notarize what you sign, add [notarytool-profile](https://codifycli.com/resources/notarytool-profile).
