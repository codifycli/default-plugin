macOS checks that a Mac app you downloaded from a website is both signed with a Developer ID certificate (which proves who made it) and notarized (uploaded to Apple and scanned for malware and given a ticket) before it will open it without a warning. Without both, it shows the "can't be opened" dialog. This applies only to software you hand out yourself. The Mac App Store signs apps for you.

Manual setup involves creating a signing request in Keychain Access, uploading it on the Apple Developer site, importing the certificate and an Apple intermediate certificate, and storing credentials for Apple's upload tool, `notarytool`.

This template does the scriptable parts and tells you what to click for the rest. It asks for your Team ID, whether you want the signing certificates, and how `notarytool` should sign in to Apple (your Apple Account, an App Store Connect API key, or neither). It only runs on a Mac.

### Before you apply

- You need a paid Apple Developer Program membership, and only your team's Account Holder can create Developer ID certificates.
- Find your Team ID (10 letters and numbers) on developer.apple.com under **Account › Membership details**.
- If `notarytool` signs in with your Apple Account, make an app-specific password at [account.apple.com](https://account.apple.com) under **Sign-In and Security › App-Specific Passwords**. Your normal password won't work.
- For an API key, create one in App Store Connect under **Users and Access › Integrations** and download the `.p8` file.

### What it does

1. **Gets a Developer ID Application certificate**, the one that signs apps, command line tools and disk images. Skipped if your keychain already has one for your team.
   - Codify creates a private key and a signing request in `~/.codify/developer-id/application/`. The request carries your full name from the Mac.
     ```bash
     openssl genrsa -out private-key.pem 2048
     openssl req -new -key private-key.pem -out CertificateSigningRequest.certSigningRequest -subj "/CN=Ada Lovelace"
     ```
   - It opens [the certificates page](https://developer.apple.com/account/resources/certificates/add) and shows the request in Finder. You pick Developer ID, upload the request, click Download and press a key in the terminal.
   - It finds the `.cer` in `~/Downloads` and checks it was made from this key. A wrong or old download gets you a message and another wait.
   - It downloads Apple's [Developer ID intermediate certificate](https://www.apple.com/certificateauthority/DeveloperIDG2CA.cer), which macOS needs to trust yours, and imports everything into your login keychain. `codesign`, `productsign` and `productbuild` may use the key without asking.
     ```bash
     security import private-key.pem -k ~/Library/Keychains/login.keychain-db -t priv -f openssl \
       -T /usr/bin/codesign -T /usr/bin/productsign -T /usr/bin/productbuild
     security import developerID_application.cer -k ~/Library/Keychains/login.keychain-db
     security import DeveloperIDG2CA.cer -k ~/Library/Keychains/login.keychain-db
     ```
   - Then the private key file is deleted, so the key only lives in your keychain.

2. **Gets a Developer ID Installer certificate** the same way if you asked for one. You only need it to sign `.pkg` installers.

3. **Saves your notarization credentials** in the keychain under a profile name (`notarytool` by default), unless you picked None. With your Apple Account, `notarytool` asks for the app-specific password in the terminal, so it never goes in a file:
   ```bash
   xcrun notarytool store-credentials notarytool --apple-id ada@example.com --team-id AB12CD34EF
   ```
   With an API key nothing is asked, and `notarytool` copies the key into the keychain. The key file is looked for in `~/Downloads` under the name Apple gives it, unless you type another path:
   ```bash
   xcrun notarytool store-credentials notarytool --key ~/Downloads/AuthKey_2X9R4HXF34.p8 --key-id 2X9R4HXF34 --issuer <issuer id>
   ```
   Apple checks the credentials before they're saved, so a typo stops the apply right away. Afterwards you notarize with `xcrun notarytool submit MyApp.zip --keychain-profile notarytool --wait`.

Once the certificate is installed, back it up. In Keychain Access, go to **My Certificates**. Right click on the certificate and export a `.p12` file. You will need this file to transfer your certificate to other Macs, and you will need to create a new certificate if you lose the key.

### Uninstalling

`codify uninstall @codify/apple-notarization` will remove the `notarytool` profile from your keychain. The certificates will not be removed, because deleting one from the keychain would throw away a private key that cannot be recovered. You can remove them using Keychain Access, and revoke them on the Apple Developer site if you no longer want them to be valid.
