# developer-id-certificate

A Developer ID certificate is a certificate Apple gives to paying developers to sign Mac software distributed outside the Mac App Store. Apps that are not signed with a Developer ID certificate (and notarized) will show a scary "can't be opened" dialog in macOS. There are two types: "Developer ID Application" for signing apps, command line tools and disk images, and "Developer ID Installer" for signing `.pkg` installers.

Creating one by hand means going through Keychain Access, the Apple Developer site and back. This resource scripts the parts that can be scripted and tells you exactly what to click for the rest. Part of the [Apple notarization group](https://codifycli.com/resources/groups/apple-notarization).

## How it works

It runs `security find-identity -v` to find a valid identity. If there's a Developer ID certificate of that type (and `teamId`, if set) already in your keychain, it does nothing.

Otherwise it:

1. Creates a private key and a certificate signing request with `openssl` in `~/.codify/developer-id/<type>/`. The name in the request is your full name on the Mac unless you set `commonName`.
2. Opens the certificates page of the Apple Developer site and selects the signing request in Finder.
3. Waits while you pick the certificate type, upload the request and click Download.
4. Finds the new `.cer` in `~/Downloads` and checks it was made from this key. If it wasn't (an older download, the wrong request), it says so and waits again.
5. Downloads Apple's Developer ID intermediate certificate, which macOS needs to trust yours, and imports the key and both certificates into your login keychain. `codesign`, `productsign` and `productbuild` may use the key without asking.
6. Deletes the private key file. The key now only lives in your keychain.

If you stop the apply half way, the key and request are stored in `~/.codify/developer-id/` and will be reused for the next apply, so that it will still match a previously downloaded certificate.

```json
[
  { "type": "developer-id-certificate", "certificateType": "application", "teamId": "AB12CD34EF" },
  { "type": "developer-id-certificate", "certificateType": "installer", "teamId": "AB12CD34EF" }
]
```

## Destroying

Destroying does nothing. Deleting the identity would throw away a private key that can't be recovered, and revoking a certificate is done on the Apple Developer site. If you really want it gone, remove it in Keychain Access.

## Notes

- Only the Account Holder of a team can create Developer ID certificates. Apple allows a limited number of them per team, so reuse one across your Macs: export it from Keychain Access (My Certificates, right click, Export) as a `.p12` and import it on the other Mac.
- Back up the exported `.p12` somewhere safe. Losing the key means making a new certificate.
- To notarize what you sign, add [notarytool-profile](https://codifycli.com/resources/notarytool-profile).
